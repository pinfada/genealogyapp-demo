// app/javascript/controllers/genealogy_tree_controller.js

import { Controller } from "@hotwired/stimulus"
import Graph from "graphology"
import Sigma from "sigma"
import { createNodeImageProgram } from "@sigma/node-image"
import forceAtlas2 from "graphology-layout-forceatlas2"
import { chemin } from "chemin"

export default class extends Controller {
  static targets = [
    "container",
    "loading",
    "error",
    "personDetails",
    "statsPanel",
    "lineagePanel"
  ]

  // Styles pour les différents types de nœuds
  nodeStyles = {
    root: { color: '#32CD32', borderColor: '#228B22' },       // Vert pour la racine
    male: { color: '#4682B4', borderColor: '#2E5984' },       // Bleu pour les hommes
    female: { color: '#DB7093', borderColor: '#BC5C7D' },     // Rose pour les femmes
    unknown: { color: '#808080', borderColor: '#606060' },    // Gris pour genre inconnu
    highlight: { color: '#FFD700', borderColor: '#FFA500' },  // Or pour la surbrillance
    selected: { color: '#32CD32', borderColor: '#228B22' }    // Vert pour la sélection
  }
  
  // Variables d'état du graphe
  hoveredNode = null
  selectedNode = null
  currentRootId = null
  requestTimeout = 60000 // 60 secondes par défaut
  maxRequestTimeout = 180000 // 3 minutes maximum
  isLargeGraphLoading = false
  currentChunkIndex = 0
  totalChunks = 0
  totalNodesExpected = 0
  totalEdgesExpected = 0
  processedNodes = 0
  processedEdges = 0
  
  connect() {
    if (!this.hasContainerTarget) return
    this.pagePath = window.location.pathname
    
    console.log("Initializing genealogy tree controller")
    
    // Vérifier les dépendances
    this.checkDependencies()
    
    // Initialiser les contrôles d'interface
    this.initializeUIControls()
    
    // Initialiser le graphe
    this.initializeGraph()
  }
  
  initializeUIControls() {
    // Attacher les événements aux contrôles d'options
    const generationsSelect = document.getElementById('generations')
    const viewModeSelect = document.getElementById('view-mode')
    const includeSpousesCheckbox = document.getElementById('include-spouses')
    const includeHalfSiblingsCheckbox = document.getElementById('include-half-siblings')
    const applyButton = document.getElementById('apply-options')
    
    if (applyButton) {
      applyButton.addEventListener('click', this.applyOptionsAndRefresh.bind(this))
    }
    
    // Auto-refresh sur changement des options principales
    if (generationsSelect) {
      generationsSelect.addEventListener('change', this.scheduleRefresh.bind(this))
    }
    if (viewModeSelect) {
      viewModeSelect.addEventListener('change', this.scheduleRefresh.bind(this))
    }
    
    // Initialiser le débouncing pour éviter trop de requêtes
    this.refreshTimeout = null
    
    // Attacher les événements aux contrôles de navigation flottants
    this.attachNavigationControls()
    
    // Attacher les événements aux filtres
    this.attachFilterControls()
  }
  
  attachNavigationControls() {
    const zoomInBtn = document.getElementById('zoom-in')
    const zoomOutBtn = document.getElementById('zoom-out')
    const fitViewBtn = document.getElementById('fit-view')
    const centerRootBtn = document.getElementById('center-root')
    const refreshBtn = document.getElementById('refresh-graph')
    
    if (zoomInBtn) zoomInBtn.addEventListener('click', this.zoomIn.bind(this))
    if (zoomOutBtn) zoomOutBtn.addEventListener('click', this.zoomOut.bind(this))
    if (fitViewBtn) fitViewBtn.addEventListener('click', this.fitGraphToView.bind(this))
    if (centerRootBtn) centerRootBtn.addEventListener('click', this.centerOnRoot.bind(this))
    if (refreshBtn) refreshBtn.addEventListener('click', this.refreshGraph.bind(this))
  }
  
  attachFilterControls() {
    const genderFilter = document.getElementById('filter-gender')
    const periodFilter = document.getElementById('filter-period')
    const aliveOnlyFilter = document.getElementById('filter-alive-only')
    const resetFilters = document.getElementById('reset-filters')
    
    const applyFilters = () => {
      const criteria = {
        gender: genderFilter?.value || 'all',
        birthPeriod: periodFilter?.value || '',
        aliveOnly: aliveOnlyFilter?.checked || false
      }
      
      // Nettoyer les critères vides
      Object.keys(criteria).forEach(key => {
        if (criteria[key] === '' || criteria[key] === 'all') {
          delete criteria[key]
        }
      })
      
      this.filterNodes(Object.keys(criteria).length > 0 ? criteria : null)
    }
    
    if (genderFilter) genderFilter.addEventListener('change', applyFilters)
    if (periodFilter) periodFilter.addEventListener('change', applyFilters)
    if (aliveOnlyFilter) aliveOnlyFilter.addEventListener('change', applyFilters)
    
    if (resetFilters) {
      resetFilters.addEventListener('click', () => {
        if (genderFilter) genderFilter.value = 'all'
        if (periodFilter) periodFilter.value = ''
        if (aliveOnlyFilter) aliveOnlyFilter.checked = false
        this.filterNodes(null) // Réinitialiser tous les filtres
      })
    }
  }
  
  scheduleRefresh() {
    // Débouncer les rafraîchissements pour éviter trop de requêtes
    if (this.refreshTimeout) {
      clearTimeout(this.refreshTimeout)
    }
    
    this.refreshTimeout = setTimeout(() => {
      this.applyOptionsAndRefresh()
    }, 1000) // Attendre 1 seconde après le dernier changement
  }
  
  applyOptionsAndRefresh() {
    // Récupérer les nouvelles options depuis l'interface
    const generationsSelect = document.getElementById('generations')
    const viewModeSelect = document.getElementById('view-mode')
    const includeSpousesCheckbox = document.getElementById('include-spouses')
    const includeHalfSiblingsCheckbox = document.getElementById('include-half-siblings')
    
    // Construire les nouveaux paramètres
    const params = new URLSearchParams(window.location.search)
    
    if (generationsSelect) {
      params.set('generations', generationsSelect.value)
    }
    if (viewModeSelect) {
      params.set('view_mode', viewModeSelect.value)
    }
    if (includeSpousesCheckbox) {
      params.set('include_spouses', includeSpousesCheckbox.checked ? '1' : '0')
    }
    if (includeHalfSiblingsCheckbox) {
      params.set('include_half_siblings', includeHalfSiblingsCheckbox.checked ? '1' : '0')
    }
    
    // Mettre à jour l'URL sans recharger la page
    const newUrl = `${window.location.pathname}?${params.toString()}`
    window.history.replaceState({}, '', newUrl)
    
    // Recharger les données du graphe
    this.loadGraphData()
  }
  
  initializeGraph() {
    // Créer l'instance graphology
    this.graph = new Graph()
    
    // Initialiser Sigma pour le rendu visuel
    this.sigma = new Sigma(this.graph, this.containerTarget, {
      allowInvalidContainer: true,
      nodeProgramClasses: {
        image: createNodeImageProgram(),
      },
      renderEdgeLabels: true,
      labelDensity: 0.8,
      labelGridCellSize: 60,
      labelFont: 'Lato, sans-serif',
      zIndex: true
    })
    
    // Ajouter les écouteurs d'événements
    this.addEventListeners()
    
    // Charger les données du graphe
    this.loadGraphData()
  }
  
  addEventListeners() {
    // Ajouter les écouteurs d'événements pour le graphe
    this.sigma.on('clickNode', this.handleNodeClick.bind(this))
    this.sigma.on('doubleClickNode', this.handleNodeDoubleClick.bind(this))
    this.sigma.on('enterNode', this.handleNodeEnter.bind(this))
    this.sigma.on('leaveNode', this.handleNodeLeave.bind(this))
    this.sigma.on('clickStage', this.handleStageClick.bind(this))
    
    // Ajouter des raccourcis clavier
    document.addEventListener('keydown', this.handleKeyDown.bind(this))
    
    // Ajouter des contrôles de zoom avec la molette
    this.containerTarget.addEventListener('wheel', this.handleWheel.bind(this), { passive: false })
    
    // Ajouter des contrôles tactiles pour mobile
    this.containerTarget.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false })
    this.containerTarget.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false })
    this.containerTarget.addEventListener('touchend', this.handleTouchEnd.bind(this))
    
    // Variables pour les gestes tactiles
    this.touchState = {
      active: false,
      lastTouches: [],
      lastDistance: 0
    }
  }
  
  handleNodeDoubleClick(event) {
    // Double-clic pour centrer et zoomer sur un nœud
    const nodeId = event.node
    this.focusOnNode(nodeId, 0.5, 800) // Zoom plus fort avec animation plus longue
  }
  
  handleStageClick(event) {
    // Clic sur l'arrière-plan pour désélectionner
    if (this.selectedNode) {
      this.deselectCurrentNode()
    }
  }
  
  handleWheel(event) {
    // Gestion avancée du zoom avec la molette
    event.preventDefault()
    
    const camera = this.sigma.getCamera()
    const { x, y } = this.sigma.viewportToGraph(event)
    
    // Facteur de zoom adaptatif
    const zoomFactor = event.deltaY > 0 ? 1.2 : 0.8
    const newRatio = Math.max(0.1, Math.min(5, camera.ratio * zoomFactor))
    
    // Zoom centré sur la position de la souris
    camera.animate(
      {
        x: x + (camera.x - x) * (newRatio / camera.ratio),
        y: y + (camera.y - y) * (newRatio / camera.ratio),
        ratio: newRatio
      },
      { duration: 200, easing: 'quadInOut' }
    )
  }
  
  handleTouchStart(event) {
    if (event.touches.length >= 2) {
      event.preventDefault()
      this.touchState.active = true
      this.touchState.lastTouches = Array.from(event.touches)
      
      if (event.touches.length === 2) {
        // Calculer la distance initiale pour le pinch-to-zoom
        const touch1 = event.touches[0]
        const touch2 = event.touches[1]
        this.touchState.lastDistance = Math.sqrt(
          Math.pow(touch2.clientX - touch1.clientX, 2) +
          Math.pow(touch2.clientY - touch1.clientY, 2)
        )
      }
    }
  }
  
  handleTouchMove(event) {
    if (this.touchState.active && event.touches.length === 2) {
      event.preventDefault()
      
      const touch1 = event.touches[0]
      const touch2 = event.touches[1]
      const distance = Math.sqrt(
        Math.pow(touch2.clientX - touch1.clientX, 2) +
        Math.pow(touch2.clientY - touch1.clientY, 2)
      )
      
      if (this.touchState.lastDistance > 0) {
        const camera = this.sigma.getCamera()
        const zoomFactor = distance / this.touchState.lastDistance
        const newRatio = Math.max(0.1, Math.min(5, camera.ratio / zoomFactor))
        
        // Centre du pinch
        const centerX = (touch1.clientX + touch2.clientX) / 2
        const centerY = (touch1.clientY + touch2.clientY) / 2
        const graphCenter = this.sigma.viewportToGraph({ x: centerX, y: centerY })
        
        camera.setState({
          x: graphCenter.x + (camera.x - graphCenter.x) * (newRatio / camera.ratio),
          y: graphCenter.y + (camera.y - graphCenter.y) * (newRatio / camera.ratio),
          ratio: newRatio
        })
      }
      
      this.touchState.lastDistance = distance
    }
  }
  
  handleTouchEnd(event) {
    if (event.touches.length < 2) {
      this.touchState.active = false
      this.touchState.lastDistance = 0
    }
  }
  
  focusOnNode(nodeId, targetRatio = 0.8, duration = 500) {
    // Focus intelligent sur un nœud avec zoom adaptatif
    if (!this.graph.hasNode(nodeId)) return
    
    const camera = this.sigma.getCamera()
    const nodeCoords = this.sigma.getNodeDisplayData(nodeId)
    
    if (nodeCoords) {
      // Calculer le zoom optimal en fonction du nombre de voisins
      const neighbors = this.graph.neighbors(nodeId)
      const optimalRatio = Math.max(0.3, Math.min(targetRatio, 2 / Math.sqrt(neighbors.length + 1)))
      
      camera.animate(
        { x: nodeCoords.x, y: nodeCoords.y, ratio: optimalRatio },
        { duration: duration, easing: 'quadInOut' }
      )
    }
  }
  
  deselectCurrentNode() {
    // Désélectionner le nœud actuel proprement
    if (this.selectedNode) {
      const oldStyle = this.getNodeStyle(this.selectedNode)
      this.graph.setNodeAttribute(this.selectedNode, 'color', oldStyle.color)
      this.graph.setNodeAttribute(this.selectedNode, 'borderColor', oldStyle.borderColor)
      this.graph.setNodeAttribute(this.selectedNode, 'highlighted', false)
      
      this.selectedNode = null
      this.hidePersonDetails()
      this.sigma.refresh()
    }
  }
  
  loadGraphData() {
    // Récupérer les paramètres de l'URL
    const urlParams = new URLSearchParams(window.location.search);
    const treeType = urlParams.get('tree_type') || 'ancestors';
    const viewMode = urlParams.get('view_mode') || 'traditional';
    const generations = urlParams.get('generations') || 5;
    const includeSpouses = urlParams.get('include_spouses') !== '0';
    const includeHalfSiblings = urlParams.get('include_half_siblings') !== '0';
    
    // Récupérer l'ID de la personne depuis l'URL
    const pathParts = this.pagePath.split('/').filter(part => part.length > 0);
    
    // Trouver les indices des segments dans l'URL
    const projectsIndex = pathParts.findIndex(part => part === 'projects');
    const genealogyIndex = pathParts.findIndex(part => part === 'genealogy');
    
    if (projectsIndex === -1 || genealogyIndex === -1) {
      this.showError('URL invalide : impossible de trouver les paramètres du projet ou de la généalogie');
      return;
    }
    
    const projectId = pathParts[projectsIndex + 1];
    const personId = pathParts[genealogyIndex + 1];
    const treeAction = pathParts[genealogyIndex + 2];
    
    if (!projectId || !personId || !treeAction) {
      this.showError('URL invalide : paramètres manquants');
      return;
    }
    
    // Construire l'URL de l'API
    const apiUrl = `/projects/${projectId}/genealogy/${personId}/${treeAction}.json` +
                  `?tree_type=${treeType}` +
                  `&view_mode=${viewMode}` +
                  `&generations=${generations}` +
                  `&include_spouses=${includeSpouses ? '1' : '0'}` +
                  `&include_half_siblings=${includeHalfSiblings ? '1' : '0'}`;
    
    console.log("Loading graph data from:", apiUrl);
    
    // Faire la requête
    fetch(apiUrl)
      .then(response => {
        if (!response.ok) {
          // Essayer de lire le JSON d'erreur pour plus de détails
          return response.json().then(errorData => {
            throw new Error(`Erreur ${response.status}: ${errorData.message || response.statusText}`)
          }).catch(() => {
            throw new Error(`Erreur ${response.status}: ${response.statusText}`)
          })
        }
        return response.json()
      })
      .then(data => {
        console.log("Tree data loaded:", data)
        
        // Vérifier si la réponse contient une erreur
        if (data.error) {
          this.showError(`Erreur serveur: ${data.message || data.error}`)
          return
        }
        
        if (this.validateData(data)) {
          this.renderGraph(data)
        } else {
          this.showError('Données invalides reçues du serveur')
        }
      })
      .catch(error => {
        console.error("Error loading graph data:", error)
        this.showError(error.message)
      })
  }

  // Méthode spécifique pour charger les graphes volumineux par morceaux
  loadLargeGraphInChunks(graphId, graphProject, filters) {
    // Réinitialiser l'état du graphe et des compteurs
    this.graph.clear()
    if (this.selectedNode) {
      this.selectedNode = null;
    }
    this.isLargeGraphLoading = true
    this.currentChunkIndex = 0
    this.totalChunks = 0
    this.processedNodes = 0
    this.processedEdges = 0
    this.totalNodesExpected = 0
    this.totalEdgesExpected = 0
    
    // Mettre à jour l'indicateur de chargement
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.textContent = "Initialisation du chargement par chunks..."
      this.loadingIndicatorTarget.classList.remove('hidden')
    }
    
    // Fonction pour charger un morceau (chunk) spécifique
    const loadChunk = (chunkIndex) => {
      // Mettre à jour l'indicateur de progression
      if (this.hasLoadingIndicatorTarget) {
        const totalProcessed = this.processedNodes + this.processedEdges
        const totalExpected = this.totalNodesExpected + this.totalEdgesExpected
        
        if (totalExpected > 0) {
          const percent = Math.round((totalProcessed / totalExpected) * 100)
          this.loadingIndicatorTarget.textContent = 
            `Chargement du graphe: ${percent}% (chunk ${chunkIndex + 1}/${this.totalChunks || '?'})...`
        } else {
          this.loadingIndicatorTarget.textContent = 
            `Chargement du graphe: chunk ${chunkIndex + 1}...`
        }
      }
      
      // Effectuer la requête pour ce morceau
      fetch(chemin(`/projects/${graphProject}/graphs/${graphId}/chunks/${chunkIndex}.json?${filters}`))
        .then(response => {
          if (!response.ok) {
            throw new Error(`Erreur HTTP: ${response.status} - ${response.statusText}`)
          }
          return response.json()
        })
        .then(chunkData => {
          // Pour le premier morceau, initialiser les métadonnées
          if (chunkIndex === 0) {
            this.totalNodesExpected = chunkData.metadata?.totalNodes || 0
            this.totalEdgesExpected = chunkData.metadata?.totalEdges || 0
            this.totalChunks = chunkData.metadata?.totalChunks || 1
            
            console.log(`Graphe volumineux: ${this.totalNodesExpected} nœuds, ${this.totalEdgesExpected} arêtes, ${this.totalChunks} chunks`)
          }
          
          // Traiter les nœuds de ce morceau
          if (Array.isArray(chunkData.nodes)) {
            // Traiter les nœuds par petits lots pour ne pas bloquer l'UI
            this.processNodesInBatches(chunkData.nodes, () => {
              // Une fois les nœuds traités, passer aux arêtes
              if (Array.isArray(chunkData.edges)) {
                this.processEdgesInBatches(chunkData.edges, () => {
                  // Une fois les arêtes traitées, passer au morceau suivant ou finaliser
                  this.currentChunkIndex = chunkIndex + 1
                  
                  // Appliquer un layout partiel après chaque chunk pour une meilleure visualisation
                  if (chunkIndex % 2 === 1) {
                    this.applyPartialLayout(5) // 5 itérations seulement pour ne pas ralentir
                  }
                  
                  // Rafraîchir le graphe périodiquement
                  this.sigma.refresh()
                  
                  // S'il y a plus de morceaux, continuer
                  if (this.currentChunkIndex < this.totalChunks) {
                    // Utiliser setTimeout pour donner le temps au navigateur de respirer
                    setTimeout(() => loadChunk(this.currentChunkIndex), 100)
                  } else {
                    // Finaliser une fois tous les morceaux chargés
                    this.isLargeGraphLoading = false
                    this.finalizeGraph()
                    console.log(`Chargement par chunks terminé: ${this.processedNodes} nœuds, ${this.processedEdges} arêtes`)
                  }
                })
              } else {
                // Pas d'arêtes dans ce morceau, passer directement au suivant
                this.currentChunkIndex = chunkIndex + 1
                if (this.currentChunkIndex < this.totalChunks) {
                  setTimeout(() => loadChunk(this.currentChunkIndex), 100)
                } else {
                  this.isLargeGraphLoading = false
                  this.finalizeGraph()
                }
              }
            })
          } else {
            // Pas de nœuds dans ce morceau, vérifier s'il y a des arêtes
            if (Array.isArray(chunkData.edges)) {
              this.processEdgesInBatches(chunkData.edges, () => {
                this.currentChunkIndex = chunkIndex + 1
                if (this.currentChunkIndex < this.totalChunks) {
                  setTimeout(() => loadChunk(this.currentChunkIndex), 100)
                } else {
                  this.isLargeGraphLoading = false
                  this.finalizeGraph()
                }
              })
            } else {
              // Ni nœuds ni arêtes, passer au morceau suivant
              this.currentChunkIndex = chunkIndex + 1
              if (this.currentChunkIndex < this.totalChunks) {
                setTimeout(() => loadChunk(this.currentChunkIndex), 100)
              } else {
                this.isLargeGraphLoading = false
                this.finalizeGraph()
              }
            }
          }
        })
        .catch(error => {
          console.error(`Erreur lors du chargement du chunk ${chunkIndex}:`, error)
          this.isLargeGraphLoading = false
          this.showError(`Erreur lors du chargement du morceau ${chunkIndex + 1}: ${error.message}`)
        })
    }
    
    // Démarrer le chargement avec le premier morceau
    loadChunk(0)
  }

  processNodesInBatches(nodes, onComplete, batchSize = 50, startIndex = 0) {
    const endIndex = Math.min(startIndex + batchSize, nodes.length);
    
    // Traiter ce lot
    for (let i = startIndex; i < endIndex; i++) {
      this.addNode(nodes[i]);
      this.processedNodes++;
    }
    
    // Mettre à jour la progression si nécessaire
    if (this.hasLoadingTarget && this.totalNodesExpected > 0) {
      const percent = Math.round(((this.processedNodes + this.processedEdges) / 
                                (this.totalNodesExpected + this.totalEdgesExpected)) * 100);
      this.loadingTarget.textContent = 
        `Chargement du graphe: ${percent}% (nœuds ${this.processedNodes}/${this.totalNodesExpected})...`;
    }
    
    // S'il reste des nœuds à traiter
    if (endIndex < nodes.length) {
      // Utiliser requestAnimationFrame pour ne pas bloquer l'UI
      requestAnimationFrame(() => {
        this.processNodesInBatches(nodes, onComplete, batchSize, endIndex);
      });
    } else {
      // Tous les nœuds ont été traités, appeler le callback
      if (typeof onComplete === 'function') {
        onComplete();
      }
    }
  }

  // Méthode pour traiter les arêtes par lots
  processEdgesInBatches(edges, onComplete, batchSize = 50, startIndex = 0) {
    const endIndex = Math.min(startIndex + batchSize, edges.length)
    
    // Traiter ce lot
    for (let i = startIndex; i < endIndex; i++) {
      this.addEdge(edges[i])
      this.processedEdges++
    }
    
    // Mettre à jour la progression si nécessaire
    if (this.hasLoadingIndicatorTarget && this.totalEdgesExpected > 0) {
      const percent = Math.round(((this.processedNodes + this.processedEdges) / 
                                (this.totalNodesExpected + this.totalEdgesExpected)) * 100)
      this.loadingIndicatorTarget.textContent = 
        `Chargement du graphe: ${percent}% (arêtes ${this.processedEdges}/${this.totalEdgesExpected})...`
    }
    
    // S'il reste des arêtes à traiter
    if (endIndex < edges.length) {
      // Utiliser requestAnimationFrame pour ne pas bloquer l'UI
      requestAnimationFrame(() => {
        this.processEdgesInBatches(edges, onComplete, batchSize, endIndex)
      })
    } else {
      // Toutes les arêtes ont été traitées, appeler le callback
      if (typeof onComplete === 'function') {
        onComplete()
      }
    }
  }

  // Méthode pour appliquer un layout léger pendant le chargement
  applyPartialLayout(iterations = 5) {
    // Appliquer seulement quelques itérations de ForceAtlas2
    forceAtlas2.assign(this.graph, {
      iterations: iterations,
      settings: {
        gravity: 1,
        scalingRatio: 1,
        barnesHutOptimize: true,  // Optimisation pour les grands graphes
        barnesHutTheta: 0.8       // Valeur plus élevée = plus rapide mais moins précis
      }
    })
  }
  
  validateData(data) {
    // Vérification plus détaillée
    if (!data) {
      console.error("Données manquantes")
      return false
    }
    
    if (!Array.isArray(data.nodes)) {
      console.error("Format de nœuds invalide", data)
      return false
    }
    
    if (!Array.isArray(data.edges)) {
      console.error("Format d'arêtes invalide", data)
      return false
    }
    
    if (data.nodes.length === 0) {
      console.warn("Aucun nœud dans les données")
      // Vous pourriez quand même retourner true ici et afficher un message à l'utilisateur
    }
    
    return true
  }

  renderGraph(data) {
    // Vider le graphe existant
    this.graph.clear()
    console.log("Rendering graph with data:", data);
    
    // Stocker l'ID de la racine
    if (data.metadata && data.metadata.root_person_id) {
      this.currentRootId = data.metadata.root_person_id.toString()
    } else {
      // Fallback: chercher le nœud racine dans les données
      const rootNode = data.nodes.find(node => node.isRoot || node.id === this.currentRootId)
      if (rootNode) {
        this.currentRootId = rootNode.id.toString()
      } else if (data.nodes.length > 0) {
        // Prendre le premier nœud comme racine par défaut
        this.currentRootId = data.nodes[0].id.toString()
      }
    }
    
    // Ajouter les nœuds
    data.nodes.forEach(node => {
      this.addNode(node)
    })
    
    // Ajouter les liens
    data.edges.forEach(edge => {
      this.addEdge(edge)
    })
    
    // Appliquer une disposition initiale
    if (data.nodes.some(node => !node.hasOwnProperty('x') || !node.hasOwnProperty('y'))) {
      this.applyInitialLayout()
    }
    
    // Centrer sur la personne racine
    this.centerOnRoot()
    
    // Mettre à jour les statistiques
    try {
      this.updateStats(data)
    } catch (error) {
      console.warn("Failed to update stats with Stimulus targets, using fallback:", error)
      this.updateStatsWithFallback(data)
    }
    
    // Si les stats n'ont pas été mises à jour, essayer la méthode de fallback
    const statsPanel = document.getElementById('tree-stats')
    if (statsPanel && (statsPanel.textContent.includes('Chargement des statistiques') || statsPanel.innerHTML.trim() === '')) {
      console.log("Stats panel still showing loading message, using fallback")
      this.updateStatsWithFallback(data)
    }
    
    // Masquer l'indicateur de chargement
    this.hideLoading()
    
    // Assurer la mise à jour des statistiques avec un délai en cas de problème de timing
    setTimeout(() => {
      const statsPanel = document.getElementById('tree-stats')
      if (statsPanel && statsPanel.textContent.includes('Chargement des statistiques')) {
        console.log("Stats still loading after timeout, forcing update")
        this.updateStatsWithFallback(data)
      }
    }, 500)
  }
  
  addNode(node) {
    if (this.graph.hasNode(node.id.toString())) return
    
    // Déterminer le style en fonction du type
    const isRoot = node.id.toString() === this.currentRootId
    const nodeType = isRoot ? 'root' : (node.gender || 'unknown')
    const nodeStyle = this.nodeStyles[nodeType]
    
    // Créer l'étiquette
    let label = node.label || `${node.first_name || ''} ${node.last_name || ''}`.trim()
    
    // Ajouter des dates si disponibles
    if (node.birth_date) {
      const birthYear = new Date(node.birth_date).getFullYear()
      const deathYear = node.death_date ? new Date(node.death_date).getFullYear() : (node.alive ? '' : '?')
      label += ` (${birthYear}${deathYear ? '-' + deathYear : ''})`
    }
    
    // Ajouter le nœud au graphe
    this.graph.addNode(node.id.toString(), {
      ...node,
      label: label,
      color: nodeStyle.color,
      borderColor: nodeStyle.borderColor,
      size: isRoot ? 8 : 5,
      highlighted: false,
      x: node.x || (Math.random() * 10 - 5),
      y: node.y || (Math.random() * 10 - 5)
    })
  }
  
  addEdge(edge) {
    const sourceId = edge.source.toString()
    const targetId = edge.target.toString()
    const edgeId = `${sourceId}-${targetId}`
    
    // Vérifier que les nœuds source et cible existent
    if (!this.graph.hasNode(sourceId) || !this.graph.hasNode(targetId)) {
      console.warn(`Cannot add edge ${edgeId}: missing source or target node`)
      return
    }
    
    // Éviter les doublons
    if (this.graph.hasEdge(edgeId)) return
    
    // Déterminer la couleur en fonction du type de relation
    let color
    switch (edge.relation_type) {
      case 'parent_child':
        color = '#3F51B5'  // Bleu indigo
        break
      case 'spouse':
        color = '#E91E63'  // Rose
        break
      case 'sibling':
        color = '#009688'  // Turquoise
        break
      default:
        color = '#757575'  // Gris
    }
    
    // Ajouter l'arête au graphe
    this.graph.addEdgeWithKey(edgeId, sourceId, targetId, {
      ...edge,
      color: color,
      size: 1,
      label: edge.relation_type
    })
  }
  
  applyInitialLayout() {
    // Appliquer une disposition initiale adaptée à la généalogie
    const rootId = this.currentRootId
    const rootNode = this.graph.getNodeAttributes(rootId)
    
    // Si le nœud racine a déjà des coordonnées, les utiliser
    if (rootNode && (rootNode.x !== undefined && rootNode.y !== undefined)) {
      return
    }
    
    // Sinon, appliquer une disposition en arbre
    if (rootNode) {
      this.graph.setNodeAttribute(rootId, 'x', 0)
      this.graph.setNodeAttribute(rootId, 'y', 0)
      
      // Déterminer la disposition en fonction du type d'arbre
      const urlParams = new URLSearchParams(window.location.search)
      const treeType = urlParams.get('tree_type') || 'ancestors'
      
      if (treeType === 'ancestors') {
        this.layoutAncestorTree(rootId)
      } else if (treeType === 'descendants') {
        this.layoutDescendantTree(rootId)
      } else {
        // Pour les autres types, une disposition en force dirigée
        forceAtlas2.assign(this.graph, {
          iterations: 100,
          settings: {
            gravity: 1,
            scalingRatio: 1
          }
        })
      }
    } else {
      // Pas de nœud racine, disposition simple en grille
      let i = 0
      this.graph.forEachNode((nodeId) => {
        const col = i % 5
        const row = Math.floor(i / 5)
        this.graph.setNodeAttribute(nodeId, 'x', col * 2)
        this.graph.setNodeAttribute(nodeId, 'y', row * 2)
        i++
      })
    }
  }
  
  layoutAncestorTree(rootId, level = 0, position = 0, visited = new Set()) {
    // Éviter les boucles infinies
    if (visited.has(rootId)) return
    visited.add(rootId)
    
    // Espacer les générations en fonction du niveau
    const y = -level * 3  // Les ancêtres sont placés vers le haut (y négatif)
    
    // Pour les niveaux supérieurs à 0, ajouter un décalage horizontal
    let x = 0
    if (level > 0) {
      const width = Math.pow(2, level)
      x = (position - width / 2 + 0.5) * 20 / width
    }
    
    // Définir la position du nœud courant
    this.graph.setNodeAttribute(rootId, 'x', x)
    this.graph.setNodeAttribute(rootId, 'y', y)
    
    // Trouver tous les parents du nœud
    const parents = []
    this.graph.forEachInEdge(rootId, (edgeId, attributes) => {
      if (attributes.relation_type === 'parent_child') {
        parents.push(attributes.source)
      }
    })
    
    // Disposer les parents
    parents.forEach((parentId, idx) => {
      const newPosition = position * 2 + idx
      this.layoutAncestorTree(parentId, level + 1, newPosition, visited)
    })
  }
  
  layoutDescendantTree(rootId, level = 0, position = 0, visited = new Set(), childCount = null) {
    // Éviter les boucles infinies
    if (visited.has(rootId)) return
    visited.add(rootId)
    
    // Trouver tous les enfants du nœud
    const children = []
    this.graph.forEachOutEdge(rootId, (edgeId, attributes) => {
      if (attributes.relation_type === 'parent_child') {
        children.push(attributes.target)
      }
    })
    
    // Calculer la largeur nécessaire pour cette branche
    const totalWidth = Math.max(1, children.length)
    const spacing = Math.max(4, 15 - level * 2) // Espacement adaptatif
    
    // Espacer les générations en fonction du niveau avec espacement adaptatif
    const y = level * (4 + level * 0.5)  // Espacement croissant avec les niveaux
    
    // Calculer la position X plus intelligemment
    let x = 0
    if (level === 0) {
      x = 0 // Racine au centre
    } else {
      // Pour les enfants, distribuer équitablement autour du parent
      const parentX = this.graph.getNodeAttribute(this.findParentOfNode(rootId), 'x') || 0
      if (childCount !== null && childCount > 1) {
        // Distribuer les enfants symétriquement autour du parent
        x = parentX + ((position - (childCount - 1) / 2) * spacing)
      } else {
        x = parentX + (position - 0.5) * spacing
      }
    }
    
    // Définir la position du nœud courant
    this.graph.setNodeAttribute(rootId, 'x', x)
    this.graph.setNodeAttribute(rootId, 'y', y)
    
    // Disposer les enfants avec une meilleure répartition
    children.forEach((childId, idx) => {
      this.layoutDescendantTree(childId, level + 1, idx, visited, children.length)
    })
  }
  
  findParentOfNode(nodeId) {
    // Trouver le parent d'un nœud pour améliorer le layout
    let parentId = null
    this.graph.forEachInEdge(nodeId, (edgeId, attributes) => {
      if (attributes.relation_type === 'parent_child') {
        parentId = attributes.source
        return true // Arrêter à la première occurrence
      }
    })
    return parentId
  }
  
  centerOnRoot() {
    if (this.currentRootId && this.graph.hasNode(this.currentRootId)) {
      const camera = this.sigma.getCamera()
      const rootCoords = this.sigma.getNodeDisplayData(this.currentRootId)
      
      if (rootCoords) {
        camera.animate(
          { x: rootCoords.x, y: rootCoords.y, ratio: 0.8 },
          { duration: 500 }
        )
      }
    }
  }
  
  updateStats(data) {
    // Mettre à jour les statistiques si un panneau est disponible
    if (!this.hasStatsPanelTarget) {
      console.warn("statsPanel target not found, using fallback")
      this.updateStatsWithFallback(data)
      return
    }
    
    // Calculer les statistiques
    const totalNodes = data.nodes.length
    const totalEdges = data.edges.length
    
    // Compter par genre
    const maleCount = data.nodes.filter(n => n.gender === 'male').length
    const femaleCount = data.nodes.filter(n => n.gender === 'female').length
    const unknownCount = totalNodes - maleCount - femaleCount
    
    // Compter par type de relation
    const relationTypes = {}
    data.edges.forEach(edge => {
      const type = edge.relation_type || 'unknown'
      relationTypes[type] = (relationTypes[type] || 0) + 1
    })
    
    // Générer le HTML
    let html = `
      <ul class="space-y-1">
        <li class="flex justify-between">
          <span>Personnes:</span>
          <span class="font-medium">${totalNodes}</span>
        </li>
        <li class="flex justify-between">
          <span>Relations:</span>
          <span class="font-medium">${totalEdges}</span>
        </li>
        <li class="flex justify-between">
          <span>Hommes:</span>
          <span class="font-medium">${maleCount}</span>
        </li>
        <li class="flex justify-between">
          <span>Femmes:</span>
          <span class="font-medium">${femaleCount}</span>
        </li>
    `
    
    // Ajouter les types de relations
    html += `
      </ul>
      <div class="mt-3 pt-3 border-t border-gray-200">
        <h4 class="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Types de relations</h4>
        <ul class="space-y-1">
    `
    
    Object.entries(relationTypes).forEach(([type, count]) => {
      html += `
        <li class="flex justify-between">
          <span>${this.formatRelationType(type)}:</span>
          <span class="font-medium">${count}</span>
        </li>
      `
    })
    
    html += `
        </ul>
      </div>
    `
    
    // Mettre à jour le panneau
    this.statsPanelTarget.innerHTML = html
  }
  
  // Méthode de fallback pour mettre à jour les statistiques si les targets ne fonctionnent pas
  updateStatsWithFallback(data) {
    // Chercher le panneau de statistiques par ID
    const statsPanel = document.getElementById('tree-stats')
    if (!statsPanel) {
      return
    }
    
    // Calculer les statistiques
    const totalNodes = data.nodes.length
    const totalEdges = data.edges.length
    
    // Compter par genre
    const maleCount = data.nodes.filter(n => n.gender === 'male').length
    const femaleCount = data.nodes.filter(n => n.gender === 'female').length
    const unknownCount = totalNodes - maleCount - femaleCount
    
    // Compter par type de relation
    const relationTypes = {}
    data.edges.forEach(edge => {
      const type = edge.relation_type || 'unknown'
      relationTypes[type] = (relationTypes[type] || 0) + 1
    })
    
    // Générer le HTML
    let html = `
      <ul class="space-y-1">
        <li class="flex justify-between">
          <span>Personnes:</span>
          <span class="font-medium">${totalNodes}</span>
        </li>
        <li class="flex justify-between">
          <span>Relations:</span>
          <span class="font-medium">${totalEdges}</span>
        </li>
        <li class="flex justify-between">
          <span>Hommes:</span>
          <span class="font-medium">${maleCount}</span>
        </li>
        <li class="flex justify-between">
          <span>Femmes:</span>
          <span class="font-medium">${femaleCount}</span>
        </li>
      </ul>
      <div class="mt-3 pt-3 border-t border-gray-200">
        <h4 class="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Types de relations</h4>
        <ul class="space-y-1">
    `
    
    Object.entries(relationTypes).forEach(([type, count]) => {
      html += `
        <li class="flex justify-between">
          <span>${this.formatRelationType(type)}:</span>
          <span class="font-medium">${count}</span>
        </li>
      `
    })
    
    html += `
        </ul>
      </div>
    `
    
    // Mettre à jour le panneau directement
    statsPanel.innerHTML = html
  }
  
  formatRelationType(type) {
    // Formater le type de relation pour l'affichage
    switch (type) {
      case 'parent_child': return 'Parent-Enfant'
      case 'spouse': return 'Mariage'
      case 'sibling': return 'Frère/Sœur'
      case 'location': return 'Lieu'
      default: return type.charAt(0).toUpperCase() + type.slice(1)
    }
  }
  
  showError(message) {
    console.error("Erreur détectée:", message || "Erreur inconnue");
      
    // Ne pas afficher d'erreur si nous avons déjà chargé des nœuds
    if (this.graph && this.graph.order > 0) {
      console.log("Le graphe contient déjà des nœuds, message d'erreur ignoré");
      return;
    }
    
    if (this.hasErrorMessageTarget) {
      // Utiliser la cible Stimulus si elle existe
      this.errorMessageTarget.textContent = message;
      if (this.hasErrorTarget) {
        this.errorTarget.classList.remove('hidden');
      }
    } else {
      // Créer un élément d'erreur temporaire
      const errorElement = document.createElement('div');
      errorElement.classList.add('error-overlay');
      errorElement.style.position = 'absolute';
      errorElement.style.inset = '0';
      errorElement.style.display = 'flex';
      errorElement.style.alignItems = 'center';
      errorElement.style.justifyContent = 'center';
      errorElement.style.backgroundColor = 'rgba(255, 255, 255, 0.9)';
      errorElement.style.zIndex = '50';
      
      let errorContent = `
        <div style="background-color: #FEE2E2; padding: 1rem 1.5rem; border-radius: 0.5rem; max-width: 26rem; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); text-align: center;">
          <svg style="margin: 0 auto 0.75rem; height: 3rem; width: 3rem; color: #EF4444;" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
          </svg>
          <h3 style="margin-bottom: 0.5rem; font-size: 1.125rem; font-weight: 600; color: #991B1B;">Erreur de chargement</h3>
          <p style="margin-bottom: 1rem; color: #B91C1C;">${message || 'Une erreur est survenue lors du chargement du graphe'}</p>
          <button class="retry-button" style="background-color: #EF4444; color: white; font-weight: 500; padding: 0.5rem 1rem; border-radius: 0.375rem; border: none; cursor: pointer;">
            Réessayer
          </button>
      `;
      
      // Si l'erreur est liée au timeout et que nous avons défini les propriétés de timeout
      if ((message.includes('délai') || message.includes('timeout') || message.includes('Timeout')) && 
          this.requestTimeout !== undefined && this.maxRequestTimeout !== undefined) {
        
        const newTimeout = Math.min(this.requestTimeout + 30000, this.maxRequestTimeout);
        
        errorContent += `
          <button class="increase-timeout-button" style="background-color: #F59E0B; color: white; font-weight: 500; padding: 0.5rem 1rem; border-radius: 0.375rem; border: none; cursor: pointer; margin-left: 0.5rem;">
            Augmenter le délai (${this.requestTimeout / 1000}s → ${newTimeout / 1000}s)
          </button>
        `;
      }
      
      errorContent += `</div>`;
      errorElement.innerHTML = errorContent;
      
      // Ajouter au conteneur
      this.containerTarget.appendChild(errorElement);
      
      // Ajouter l'écouteur d'événement pour le bouton "Réessayer"
      const retryButton = errorElement.querySelector('.retry-button');
      if (retryButton) {
        retryButton.addEventListener('click', () => {
          // Supprimer l'erreur avant de réessayer
          if (this.containerTarget.contains(errorElement)) {
            this.containerTarget.removeChild(errorElement);
          }
          this.refreshGraph();
        });
      }
      
      // Ajouter l'écouteur d'événement pour le bouton "Augmenter le délai"
      const timeoutButton = errorElement.querySelector('.increase-timeout-button');
      if (timeoutButton) {
        timeoutButton.addEventListener('click', () => {
          // Supprimer l'erreur avant d'augmenter le délai
          if (this.containerTarget.contains(errorElement)) {
            this.containerTarget.removeChild(errorElement);
          }
          
          // Vérifier si la méthode existe
          if (typeof this.increaseTimeout === 'function') {
            this.increaseTimeout();
          } else {
            // Implémentation de secours si la méthode n'existe pas
            this.requestTimeout = Math.min(this.requestTimeout + 30000, this.maxRequestTimeout);
            console.log(`Délai augmenté à ${this.requestTimeout / 1000} secondes`);
            this.refreshGraph();
          }
        });
      }
    }
    
    // Masquer l'indicateur de chargement
    this.hideLoading();
  }
  
  hideLoading() {
    // Masquer l'indicateur de chargement
    if (this.hasLoadingTarget) {
      this.loadingTarget.classList.add('hidden')
    }
  }
  
  // Gestionnaires d'événements
  
  handleNodeClick(event) {
    const nodeId = event.node
    const attributes = this.graph.getNodeAttributes(nodeId)
    
    // Mettre à jour la sélection
    if (this.selectedNode) {
      // Désélectionner l'ancien nœud
      const oldStyle = this.getNodeStyle(this.selectedNode)
      this.graph.setNodeAttribute(this.selectedNode, 'color', oldStyle.color)
      this.graph.setNodeAttribute(this.selectedNode, 'borderColor', oldStyle.borderColor)
      this.graph.setNodeAttribute(this.selectedNode, 'highlighted', false)
    }
    
    if (this.selectedNode !== nodeId) {
      // Sélectionner le nouveau nœud
      this.selectedNode = nodeId
      this.graph.setNodeAttribute(nodeId, 'color', this.nodeStyles.selected.color)
      this.graph.setNodeAttribute(nodeId, 'borderColor', this.nodeStyles.selected.borderColor)
      this.graph.setNodeAttribute(nodeId, 'highlighted', true)
      
      // Afficher les détails
      this.showPersonDetails(attributes)
    } else {
      // Si on clique sur le même nœud, le désélectionner
      this.selectedNode = null
      this.hidePersonDetails()
    }
    
    this.sigma.refresh()
  }
  
  handleNodeEnter(event) {
    const nodeId = event.node
    
    // Ne pas survoler les nœuds déjà sélectionnés
    if (this.selectedNode === nodeId) return
    
    // Conserver l'état survolé
    this.hoveredNode = nodeId
    
    // Mettre en surbrillance le nœud et ses voisins
    this.graph.setNodeAttribute(nodeId, 'highlighted', true)
    
    // Mettre en surbrillance les arêtes connectées
    this.graph.forEachEdge((edgeId, attributes) => {
      if (attributes.source === nodeId || attributes.target === nodeId) {
        this.graph.setEdgeAttribute(edgeId, 'highlighted', true)
        
        // Mettre en surbrillance le nœud à l'autre extrémité
        const otherNodeId = attributes.source === nodeId ? attributes.target : attributes.source
        if (this.selectedNode !== otherNodeId) {
          this.graph.setNodeAttribute(otherNodeId, 'highlighted', true)
        }
      }
    })
    
    this.sigma.refresh()
  }
  
  handleNodeLeave(event) {
    const nodeId = event.node
    
    // Réinitialiser l'état survolé
    this.hoveredNode = null
    
    // Ne pas modifier les nœuds sélectionnés
    if (this.selectedNode === nodeId) return
    
    // Réinitialiser la surbrillance
    this.graph.setNodeAttribute(nodeId, 'highlighted', false)
    
    // Réinitialiser les arêtes et nœuds voisins
    this.graph.forEachEdge((edgeId, attributes) => {
      if (attributes.source === nodeId || attributes.target === nodeId) {
        this.graph.setEdgeAttribute(edgeId, 'highlighted', false)
        
        const otherNodeId = attributes.source === nodeId ? attributes.target : attributes.source
        // Ne pas modifier les nœuds sélectionnés
        if (this.selectedNode !== otherNodeId) {
          this.graph.setNodeAttribute(otherNodeId, 'highlighted', false)
        }
      }
    })
    
    this.sigma.refresh()
  }
  
  handleKeyDown(event) {
    // Gestion des raccourcis clavier
    if (event.key === 'Escape') {
      // Échap pour désélectionner
      this.deselectCurrentNode()
    } else if (event.key === 'c' || event.key === 'C') {
      // C pour centrer sur la racine
      this.centerOnRoot()
    } else if (event.key === 'f' || event.key === 'F') {
      // F pour fit (ajuster la vue pour voir tout le graphe)
      this.fitGraphToView()
    } else if (event.key === 'r' || event.key === 'R') {
      // R pour recharger
      this.refreshGraph()
    } else if (event.key === '+' || event.key === '=') {
      // + pour zoomer
      this.zoomIn()
    } else if (event.key === '-' || event.key === '_') {
      // - pour dézoomer
      this.zoomOut()
    }
  }
  
  fitGraphToView() {
    // Ajuster la vue pour voir tout le graphe
    if (this.graph.order === 0) return
    
    const camera = this.sigma.getCamera()
    
    // Calculer les bornes du graphe
    let minX = Infinity, maxX = -Infinity
    let minY = Infinity, maxY = -Infinity
    
    this.graph.forEachNode((nodeId, attributes) => {
      minX = Math.min(minX, attributes.x)
      maxX = Math.max(maxX, attributes.x)
      minY = Math.min(minY, attributes.y)
      maxY = Math.max(maxY, attributes.y)
    })
    
    // Calculer le centre et le facteur de zoom
    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    const width = maxX - minX
    const height = maxY - minY
    
    // Ajouter une marge de 20%
    const margin = 1.2
    const containerRect = this.containerTarget.getBoundingClientRect()
    const ratioX = (containerRect.width / width) * margin
    const ratioY = (containerRect.height / height) * margin
    const ratio = Math.min(ratioX, ratioY, 2) // Limiter le zoom maximum
    
    camera.animate(
      { x: centerX, y: centerY, ratio: Math.max(0.1, ratio) },
      { duration: 800, easing: 'quadInOut' }
    )
  }
  
  zoomIn() {
    const camera = this.sigma.getCamera()
    const newRatio = Math.max(0.1, camera.ratio * 0.8)
    camera.animate({ ratio: newRatio }, { duration: 200 })
  }
  
  zoomOut() {
    const camera = this.sigma.getCamera()
    const newRatio = Math.min(5, camera.ratio * 1.2)
    camera.animate({ ratio: newRatio }, { duration: 200 })
  }
  
  // Système de filtrage avancé des nœuds
  filterNodes(criteria) {
    if (!criteria || Object.keys(criteria).length === 0) {
      // Réinitialiser - montrer tous les nœuds
      this.graph.forEachNode((nodeId) => {
        this.graph.setNodeAttribute(nodeId, 'hidden', false)
      })
      this.graph.forEachEdge((edgeId) => {
        this.graph.setEdgeAttribute(edgeId, 'hidden', false)
      })
    } else {
      // Appliquer les filtres
      this.graph.forEachNode((nodeId, attributes) => {
        let visible = true
        
        // Filtre par genre
        if (criteria.gender && criteria.gender !== 'all') {
          visible = visible && attributes.gender === criteria.gender
        }
        
        // Filtre par génération (basé sur la distance de la racine)
        if (criteria.maxGeneration !== undefined) {
          const distance = this.calculateDistanceFromRoot(nodeId)
          visible = visible && distance <= criteria.maxGeneration
        }
        
        // Filtre par statut vital
        if (criteria.aliveOnly) {
          visible = visible && attributes.alive !== false
        }
        
        // Filtre par période de naissance
        if (criteria.birthPeriod && attributes.birth_date) {
          const birthYear = new Date(attributes.birth_date).getFullYear()
          visible = visible && this.isInPeriod(birthYear, criteria.birthPeriod)
        }
        
        this.graph.setNodeAttribute(nodeId, 'hidden', !visible)
      })
      
      // Masquer les arêtes dont au moins un nœud est masqué
      this.graph.forEachEdge((edgeId, attributes) => {
        const sourceHidden = this.graph.getNodeAttribute(attributes.source, 'hidden')
        const targetHidden = this.graph.getNodeAttribute(attributes.target, 'hidden')
        this.graph.setEdgeAttribute(edgeId, 'hidden', sourceHidden || targetHidden)
      })
    }
    
    this.sigma.refresh()
  }
  
  calculateDistanceFromRoot(nodeId) {
    // BFS pour calculer la distance depuis la racine
    if (!this.currentRootId || nodeId === this.currentRootId) return 0
    
    const queue = [{ id: this.currentRootId, distance: 0 }]
    const visited = new Set([this.currentRootId])
    
    while (queue.length > 0) {
      const { id, distance } = queue.shift()
      
      // Examiner tous les voisins
      this.graph.forEachNeighbor(id, (neighborId) => {
        if (neighborId === nodeId) return distance + 1
        
        if (!visited.has(neighborId)) {
          visited.add(neighborId)
          queue.push({ id: neighborId, distance: distance + 1 })
        }
      })
    }
    
    return Infinity // Pas connecté à la racine
  }
  
  isInPeriod(year, period) {
    switch (period) {
      case 'before_1900': return year < 1900
      case '1900_1950': return year >= 1900 && year < 1950
      case '1950_2000': return year >= 1950 && year < 2000
      case 'after_2000': return year >= 2000
      default: return true
    }
  }
  
  // Utilitaires
  
  checkDependencies() {
    const dependencies = {
      'Graph': typeof Graph !== 'undefined',
      'Sigma': typeof Sigma !== 'undefined',
      'forceAtlas2': typeof forceAtlas2 !== 'undefined',
      'createNodeImageProgram': typeof createNodeImageProgram !== 'undefined'
    }
    
    console.log("Dependency check:", dependencies)
    
    const missing = Object.entries(dependencies)
      .filter(([name, available]) => !available)
      .map(([name]) => name)
    
    if (missing.length > 0) {
      console.error("Missing dependencies:", missing)
      this.showError(`Bibliothèques manquantes: ${missing.join(', ')}`)
      return false
    }
    
    return true
  }
  
  getNodeStyle(nodeId) {
    // Déterminer le style en fonction du type de nœud
    const attributes = this.graph.getNodeAttributes(nodeId)
    const isRoot = nodeId === this.currentRootId
    
    if (isRoot) {
      return this.nodeStyles.root
    }
    
    return this.nodeStyles[attributes.gender || 'unknown']
  }
  
  showPersonDetails(attributes) {
    // Afficher les détails d'une personne
    if (this.hasPersonDetailsTarget) {
      const birthDate = attributes.birth_date 
        ? new Date(attributes.birth_date).toLocaleDateString()
        : 'Inconnue'
        
      const deathDate = attributes.death_date
        ? new Date(attributes.death_date).toLocaleDateString()
        : (attributes.alive === false ? 'Inconnue' : '')
      
      let html = `
        <div class="p-4">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-medium text-gray-900">${attributes.label}</h3>
            <button class="text-gray-400 hover:text-gray-500" data-action="genealogy-tree#hidePersonDetails">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd" />
              </svg>
            </button>
          </div>
          
          <div class="mb-4 pb-4 border-b border-gray-200">
            <p class="text-sm text-gray-600 mb-1">
              <span class="font-medium">Naissance:</span> ${birthDate}
            </p>
            ${deathDate ? `
              <p class="text-sm text-gray-600 mb-1">
                <span class="font-medium">Décès:</span> ${deathDate}
              </p>
            ` : ''}
            ${attributes.city_id ? `
              <p class="text-sm text-gray-600 mb-1">
                <span class="font-medium">Lieu:</span> ${attributes.city_name || 'Ville #' + attributes.city_id}
              </p>
            ` : ''}
          </div>
          
          <div class="mb-4">
            <h4 class="text-sm font-medium text-gray-700 mb-2">Relations</h4>
            
            <div class="space-y-1">
              <p class="text-sm" data-relation-count="parents">Chargement des relations...</p>
            </div>
          </div>
          
          <div class="flex space-x-2 pt-2">
            <button data-action="genealogy-tree#centerOnNode" data-node-id="${attributes.id}" class="flex-1 px-3 py-1.5 bg-blue-50 text-blue-600 text-sm rounded border border-blue-200 hover:bg-blue-100">
              Centrer
            </button>
            <button data-action="genealogy-tree#exploreFromNode" data-node-id="${attributes.id}" class="flex-1 px-3 py-1.5 bg-green-50 text-green-600 text-sm rounded border border-green-200 hover:bg-green-100">
              Explorer
            </button>
          </div>
        </div>
      `
      
      this.personDetailsTarget.innerHTML = html
      this.personDetailsTarget.classList.remove('hidden')
      
      // Charger les informations sur les relations
      this.loadRelationshipInfo(attributes.id)
    }
  }
  
  hidePersonDetails() {
    // Masquer les détails de la personne
    if (this.hasPersonDetailsTarget) {
      this.personDetailsTarget.classList.add('hidden')
    }
  }
  
  loadRelationshipInfo(nodeId) {
    // Comptage des relations
    const relations = {
      parents: 0,
      children: 0,
      spouses: 0,
      siblings: 0
    }
    
    // Compter les parents et frères/sœurs
    this.graph.forEachInEdge(nodeId, (edgeId, attributes) => {
      if (attributes.relation_type === 'parent_child') {
        relations.parents++
      } else if (attributes.relation_type === 'sibling') {
        relations.siblings++
      }
    })
    
    // Compter les enfants
    this.graph.forEachOutEdge(nodeId, (edgeId, attributes) => {
      if (attributes.relation_type === 'parent_child') {
        relations.children++
      }
    })
    
    // Compter les conjoints
    this.graph.forEachEdge(nodeId, (edgeId, attributes) => {
      if (attributes.relation_type === 'spouse') {
        relations.spouses++
      }
    })
    
    // Mettre à jour l'affichage
    const relationDiv = this.personDetailsTarget.querySelector('[data-relation-count="parents"]')
    if (relationDiv) {
      let html = ''
      
      if (relations.parents > 0) {
        html += `<p class="text-sm"><span class="font-medium">Parents:</span> ${relations.parents}</p>`
      }
      if (relations.children > 0) {
        html += `<p class="text-sm"><span class="font-medium">Enfants:</span> ${relations.children}</p>`
      }
      if (relations.spouses > 0) {
        html += `<p class="text-sm"><span class="font-medium">Conjoints:</span> ${relations.spouses}</p>`
      }
      if (relations.siblings > 0) {
        html += `<p class="text-sm"><span class="font-medium">Frères/Sœurs:</span> ${relations.siblings}</p>`
      }
      
      if (html === '') {
        html = '<p class="text-sm text-gray-500">Aucune relation connue</p>'
      }
      
      relationDiv.innerHTML = html
    }
  }
  
  centerOnNode(event) {
    // Centrer la vue sur un nœud spécifique
    const nodeId = event.currentTarget.dataset.nodeId
    if (!this.graph.hasNode(nodeId)) return
    
    const camera = this.sigma.getCamera()
    const nodeCoords = this.sigma.getNodeDisplayData(nodeId)
    
    if (nodeCoords) {
      camera.animate(
        { x: nodeCoords.x, y: nodeCoords.y, ratio: 0.8 },
        { duration: 500 }
      )
    }
  }
  
  exploreFromNode(event) {
    // Rediriger vers la page du nœud sélectionné
    const nodeId = event.currentTarget.dataset.nodeId
    const urlParams = new URLSearchParams(window.location.search)
    const treeType = urlParams.get('tree_type') || 'ancestors'
    
    // Construire l'URL
    const currentPath = window.location.pathname
    const basePath = currentPath.substring(0, currentPath.lastIndexOf('/'))
    
    // Rediriger
    window.location.href = `${basePath}/${nodeId}?tree_type=${treeType}`
  }
  
  refreshGraph() {
    // Recharger le graphique
    console.log("Refreshing graph...")
    this.loadGraphData()
  }
  
  // Méthodes pour l'exportation
  
  exportAsPNG() {
    if (!this.sigma) return
    
    // Créer un canvas temporaire pour le rendu
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    const pixelRatio = window.devicePixelRatio || 1
    
    // Définir les dimensions
    const width = this.containerTarget.offsetWidth
    const height = this.containerTarget.offsetHeight
    canvas.width = width * pixelRatio
    canvas.height = height * pixelRatio
    context.scale(pixelRatio, pixelRatio)
    
    // Copier le rendu du graphe
    const renderer = this.sigma.getRenderer()
    const webglCanvas = renderer.getCanvas()
    context.drawImage(webglCanvas, 0, 0, width, height)
    
    // Ajouter des métadonnées
    context.fillStyle = 'rgba(255, 255, 255, 0.8)'
    context.fillRect(10, height - 40, 250, 30)
    context.fillStyle = 'rgba(0, 0, 0, 0.8)'
    context.font = '12px Arial'
    const title = document.title || 'Arbre généalogique'
    context.fillText(`${title} - Exporté le ${new Date().toLocaleString()}`, 15, height - 20)
    
    // Télécharger l'image
    const dataURL = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.href = dataURL
    link.download = `arbre_genealogique_${this.currentRootId}_${Date.now()}.png`
    link.click()
  }

  // Méthode pour permettre à l'utilisateur d'augmenter le timeout si nécessaire
  increaseTimeout() {
    // Augmenter le timeout de 30 secondes à chaque appel, jusqu'à la limite maximale
    this.requestTimeout = Math.min(this.requestTimeout + 30000, this.maxRequestTimeout)
    this.showMessage(`Délai d'attente augmenté à ${this.requestTimeout / 1000} secondes`)
    this.refreshGraph()
  }
  
  exportAsSVG() {
    if (!this.sigma) return
    
    // Créer un élément SVG
    const svgNamespace = "http://www.w3.org/2000/svg"
    const svg = document.createElementNS(svgNamespace, "svg")
    const width = this.containerTarget.offsetWidth
    const height = this.containerTarget.offsetHeight
    
    svg.setAttribute("width", width)
    svg.setAttribute("height", height)
    svg.setAttribute("xmlns", svgNamespace)
    
    // Ajouter un fond blanc
    const background = document.createElementNS(svgNamespace, "rect")
    background.setAttribute("width", "100%")
    background.setAttribute("height", "100%")
    background.setAttribute("fill", "white")
    svg.appendChild(background)
    
    // Ajouter les arêtes
    this.graph.forEachEdge((edgeId, attributes) => {
      const sourceData = this.sigma.getNodeDisplayData(attributes.source)
      const targetData = this.sigma.getNodeDisplayData(attributes.target)
      
      if (!sourceData || !targetData) return
      
      const line = document.createElementNS(svgNamespace, "line")
      line.setAttribute("x1", sourceData.x)
      line.setAttribute("y1", sourceData.y)
      line.setAttribute("x2", targetData.x)
      line.setAttribute("y2", targetData.y)
      line.setAttribute("stroke", attributes.color)
      line.setAttribute("stroke-width", attributes.size || 1)
      
      svg.appendChild(line)
    })
    
    // Ajouter les nœuds
    this.graph.forEachNode((nodeId, attributes) => {
      const displayData = this.sigma.getNodeDisplayData(nodeId)
      if (!displayData) return
      
      const circle = document.createElementNS(svgNamespace, "circle")
      circle.setAttribute("cx", displayData.x)
      circle.setAttribute("cy", displayData.y)
      circle.setAttribute("r", displayData.size)
      circle.setAttribute("fill", attributes.color)
      
      svg.appendChild(circle)
      
      // Ajouter les étiquettes
      if (attributes.label) {
        const text = document.createElementNS(svgNamespace, "text")
        text.setAttribute("x", displayData.x + displayData.size + 2)
        text.setAttribute("y", displayData.y + 4)
        text.setAttribute("font-family", "Arial")
        text.setAttribute("font-size", "10px")
        text.setAttribute("fill", "#333")
        text.textContent = attributes.label
        
        svg.appendChild(text)
      }
    })
    
    // Ajouter des métadonnées
    const metadata = document.createElementNS(svgNamespace, "text")
    metadata.setAttribute("x", 15)
    metadata.setAttribute("y", height - 15)
    metadata.setAttribute("font-family", "Arial")
    metadata.setAttribute("font-size", "10px")
    metadata.setAttribute("fill", "#666")
    const title = document.title || 'Arbre généalogique'
    metadata.textContent = `${title} - Exporté le ${new Date().toLocaleString()}`
    svg.appendChild(metadata)
    
    // Convertir en chaîne et télécharger
    const serializer = new XMLSerializer()
    const svgString = serializer.serializeToString(svg)
    const svgBlob = new Blob([svgString], { type: "image/svg+xml" })
    const url = URL.createObjectURL(svgBlob)
    
    const link = document.createElement("a")
    link.href = url
    link.download = `arbre_genealogique_${this.currentRootId}_${Date.now()}.svg`
    link.click()
    
    URL.revokeObjectURL(url)
  }
};
