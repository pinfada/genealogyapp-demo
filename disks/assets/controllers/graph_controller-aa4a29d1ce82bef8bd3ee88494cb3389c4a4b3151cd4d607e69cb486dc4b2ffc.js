// app/javascript/controllers/graph_controller.js

import { Controller } from "@hotwired/stimulus"
import Graph from "graphology"
import Sigma from "sigma"
import { createNodeImageProgram } from "@sigma/node-image"
import forceAtlas2 from "graphology-layout-forceatlas2"
import { chemin } from "chemin"

export default class extends Controller {
  static targets = ["container", 
                    "filter", 
                    "search", 
                    "loadingIndicator", 
                    "errorMessage", 
                    "nodeDetails", 
                    "statsPanel",
                    "minimap",          // Pour la miniature de navigation
                    "familiesPanel",    // Pour le panneau des familles détectées
                    "selectionInfo",    // Pour l'affichage des infos de sélection
                    "layoutButton",     // Pour le bouton d'animation du layout
                    "viewModeButton",   // Pour le bouton de mode de visualisation
                    "statsButton"       // Pour le bouton de statistiques
                  ]

  // Styles pour les différents types de nœuds
  nodeStyles = {
    person: { color: '#727EE0', borderColor: '#4F5BD5' },
    city: { color: '#FA4F40', borderColor: '#D83121' },
    highlight: { color: '#FFD700', borderColor: '#FFA500' },
    selected: { color: '#32CD32', borderColor: '#228B22' }
  }
  
  // Variables d'état du graphe
  selectedNodes = new Set()
  hoveredNode = null
  layoutRunning = false
  viewMode = 'default' // Modes disponibles: default, highlight, clusters
  layoutSettings = {
    iterations: 100,
    settings: {
      gravity: 1,
      scalingRatio: 1
    }
  }
  
  connect() {
    // Vérifier si les conditions d'initialisation sont remplies
    if (!this.hasContainerTarget || this.element.dataset.graphInitialize !== "true") {
      console.log("Graph initialization conditions not met, skipping")
      return
    }

    console.log("Initializing graph controller", this.element.dataset)
    
    // Initialiser le graphe
    this.ensureContainerDimensions()
    this.initializeControls()
    this.initializeSigma()
    this.loadGraphData()
    this.addEventListeners()

    // Initialiser la minimap et le panneau des familles si disponibles
    if (this.hasMinimapTarget) {
      this.initializeMinimap()
    }
    
    if (this.hasFamiliesPanelTarget) {
      // Le panneau des familles sera initialisé après le chargement des données
      this.familiesPanelTarget.classList.add('hidden')
    }

  }

  // Initialisation de la minimap
  initializeMinimap() {
    if (!this.hasMinimapTarget || !this.graph || !this.sigma) return
    
    // Créer une instance de minimap
    try {
      const minimap = document.createElement('div')
      minimap.style.width = '100%'
      minimap.style.height = '100%'
      minimap.style.position = 'relative'
      minimap.style.overflow = 'hidden'
      minimap.style.borderRadius = '4px'
      
      // Vider la cible et ajouter l'élément
      this.minimapTarget.innerHTML = ''
      this.minimapTarget.appendChild(minimap)
      
      // Fonction pour dessiner la minimap
      const drawMinimap = () => {
        // S'assurer que la minimap existe toujours
        if (!this.minimapTarget || !this.graph) return
        
        // Obtenir la taille disponible
        const width = this.minimapTarget.offsetWidth
        const height = this.minimapTarget.offsetHeight
        
        // Créer un canvas pour dessiner
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        minimap.innerHTML = ''
        minimap.appendChild(canvas)
        
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        
        // Fond blanc
        ctx.fillStyle = '#f9fafb'
        ctx.fillRect(0, 0, width, height)
        
        // Calculer les limites du graphe
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        
        this.graph.forEachNode((nodeId, attributes) => {
          if (!attributes.hidden) {
            const x = attributes.x
            const y = attributes.y
            
            minX = Math.min(minX, x)
            minY = Math.min(minY, y)
            maxX = Math.max(maxX, x)
            maxY = Math.max(maxY, y)
          }
        })
        
        // Ajouter une marge
        const padding = 10
        minX -= padding
        minY -= padding
        maxX += padding
        maxY += padding
        
        // Calculer les facteurs d'échelle
        const graphWidth = maxX - minX
        const graphHeight = maxY - minY
        
        // Éviter la division par zéro
        const scaleX = graphWidth > 0 ? (width - 20) / graphWidth : 1
        const scaleY = graphHeight > 0 ? (height - 20) / graphHeight : 1
        
        // Utiliser la plus petite échelle pour maintenir les proportions
        const scale = Math.min(scaleX, scaleY)
        
        // Dessiner les arêtes
        ctx.strokeStyle = '#d1d5db'
        ctx.lineWidth = 0.5
        
        this.graph.forEachEdge((edgeId, attributes) => {
          if (attributes.hidden) return
          
          const sourceNode = this.graph.getNodeAttributes(attributes.source)
          const targetNode = this.graph.getNodeAttributes(attributes.target)
          
          if (!sourceNode || !targetNode || sourceNode.hidden || targetNode.hidden) return
          
          const sourceX = 10 + (sourceNode.x - minX) * scale
          const sourceY = 10 + (sourceNode.y - minY) * scale
          const targetX = 10 + (targetNode.x - minX) * scale
          const targetY = 10 + (targetNode.y - minY) * scale
          
          ctx.beginPath()
          ctx.moveTo(sourceX, sourceY)
          ctx.lineTo(targetX, targetY)
          ctx.stroke()
        })
        
        // Dessiner les nœuds
        this.graph.forEachNode((nodeId, attributes) => {
          if (attributes.hidden) return
          
          const x = 10 + (attributes.x - minX) * scale
          const y = 10 + (attributes.y - minY) * scale
          const size = 2 + (attributes.size || 3) * 0.1
          
          ctx.beginPath()
          ctx.arc(x, y, size, 0, 2 * Math.PI)
          
          // Couleur selon le type
          if (String(nodeId).startsWith('city_')) {
            ctx.fillStyle = '#ef4444' // Rouge pour les villes
          } else if (this.selectedNodes.has(nodeId)) {
            ctx.fillStyle = '#10b981' // Vert pour les nœuds sélectionnés
          } else {
            ctx.fillStyle = '#3b82f6' // Bleu pour les personnes
          }
          
          ctx.fill()
        })
        
        // Dessiner le viewport actuel
        if (this.sigma) {
          const camera = this.sigma.getCamera()
          const viewportCenter = camera.getState()
          const viewportRatio = camera.getState().ratio
          
          // Calculer les limites du viewport actuel
          const viewportWidth = (this.containerTarget.offsetWidth / viewportRatio) / scale
          const viewportHeight = (this.containerTarget.offsetHeight / viewportRatio) / scale
          
          const viewportX = 10 + ((viewportCenter.x - (viewportWidth / 2 / scale)) - minX) * scale
          const viewportY = 10 + ((viewportCenter.y - (viewportHeight / 2 / scale)) - minY) * scale
          
          // Dessiner un rectangle pour le viewport
          ctx.strokeStyle = '#2563eb'
          ctx.lineWidth = 1.5
          ctx.strokeRect(viewportX, viewportY, viewportWidth * scale, viewportHeight * scale)
        }
        
        // Ajouter un écouteur de clic pour naviguer dans la minimap
        canvas.addEventListener('click', (event) => {
          if (!this.sigma) return
          
          const rect = canvas.getBoundingClientRect()
          const x = event.clientX - rect.left
          const y = event.clientY - rect.top
          
          // Convertir les coordonnées de la minimap en coordonnées du graphe
          const graphX = minX + (x - 10) / scale
          const graphY = minY + (y - 10) / scale
          
          // Animer la caméra vers ce point
          const camera = this.sigma.getCamera()
          camera.animate({ x: graphX, y: graphY }, { duration: 500 })
        })
      }
      
      // Dessiner la minimap initialement
      drawMinimap()
      
      // Mettre à jour la minimap lors des événements du graphe
      this.sigma.on('afterRender', drawMinimap)
      
      // Créer un observateur de redimensionnement
      const resizeObserver = new ResizeObserver(() => {
        drawMinimap()
      })
      
      resizeObserver.observe(this.minimapTarget)
      
      // Stocker l'observateur pour le nettoyage
      this.minimapResizeObserver = resizeObserver
      
    } catch (error) {
      console.error('Error initializing minimap:', error)
      this.minimapTarget.innerHTML = '<div class="p-2 text-xs text-red-600">Erreur d\'initialisation de la minimap</div>'
    }
  }

  // Méthode pour afficher le panneau des familles
  showFamiliesPanel() {
    if (!this.hasFamiliesPanelTarget || !this.graph) return
    
    try {
      // Identifier les clusters familiaux
      const families = this.identifyFamilyClusters()
      
      // Si aucune famille trouvée
      if (!families.length) {
        this.familiesPanelTarget.innerHTML = `
          <div class="flex items-center justify-center p-6 text-gray-500">
            <p class="text-center">Aucun groupe familial détecté dans ce graphe.</p>
          </div>
        `
        this.familiesPanelTarget.classList.remove('hidden')
        return
      }
      
      // Générer le contenu HTML
      let html = `
        <h3 class="text-lg font-semibold text-gray-900 mb-4 flex items-center">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          ${families.length} Groupes familiaux détectés
        </h3>
        
        <div class="divide-y divide-gray-200">
      `
      
      // Afficher chaque famille (limiter aux 10 plus grandes)
      const displayedFamilies = families.slice(0, 10)
      
      displayedFamilies.forEach((family, index) => {
        // Obtenir les informations sur le membre central
        let centralMemberName = "Inconnu"
        if (family.central_member) {
          const centralMember = this.graph.getNodeAttributes(family.central_member)
          if (centralMember) {
            centralMemberName = centralMember.label || "Inconnu"
          }
        }
        
        // Générer une couleur légèrement aléatoire pour la famille
        const hue = ((index * 137) % 360) // Distribution plus uniforme des couleurs
        const saturation = 70 + Math.floor(Math.random() * 20) // 70-90%
        const lightness = 45 + Math.floor(Math.random() * 10) // 45-55%
        const bgColor = `hsl(${hue}, ${saturation}%, ${lightness}%)`
        const textColor = lightness < 50 ? 'text-white' : 'text-gray-900'
        
        html += `
          <div class="py-4">
            <div class="flex items-center">
              <div class="flex-shrink-0 mr-3">
                <div class="h-10 w-10 rounded-full flex items-center justify-center text-lg font-bold" style="background-color: ${bgColor}">
                  <span class="${textColor}">${index + 1}</span>
                </div>
              </div>
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-gray-900 truncate">
                  Famille ${index + 1}
                </p>
                <p class="text-sm text-gray-500 truncate">
                  ${family.size} membre${family.size > 1 ? 's' : ''}
                </p>
              </div>
              <div class="inline-flex text-sm">
                <button 
                  data-action="click->graph#focusOnFamily" 
                  data-family-index="${index}"
                  class="inline-flex items-center px-2.5 py-1.5 border border-gray-300 text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  Voir
                </button>
              </div>
            </div>
            
            <div class="mt-2 max-w-full overflow-x-auto">
              <div class="flex flex-wrap gap-1">
                ${family.members.slice(0, 5).map(memberId => {
                  const member = this.graph.getNodeAttributes(memberId)
                  return `
                    <button 
                      data-action="click->graph#selectNode" 
                      data-node-id="${memberId}"
                      class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800"
                    >
                      ${member?.label || 'Inconnu'}
                    </button>
                  `
                }).join('')}
                ${family.members.length > 5 ? `
                  <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">
                    +${family.members.length - 5} autres
                  </span>
                ` : ''}
              </div>
            </div>
          </div>
        `
      })
      
      // Si plus de 10 familles, indiquer qu'il y en a d'autres
      if (families.length > 10) {
        html += `
          <div class="py-4 text-center text-sm text-gray-500">
            ${families.length - 10} autres groupes familiaux non affichés
          </div>
        `
      }
      
      html += `
        </div>
        <div class="pt-4 flex justify-end">
          <button 
            data-action="click->graph#hideFamiliesPanel" 
            class="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
            Fermer
          </button>
        </div>
      `
      
      // Mettre à jour le panneau et l'afficher
      this.familiesPanelTarget.innerHTML = html
      this.familiesPanelTarget.classList.remove('hidden')
      
    } catch (error) {
      console.error('Error showing families panel:', error)
      this.familiesPanelTarget.innerHTML = `
        <div class="p-4 text-red-600">
          <p>Erreur lors de l'affichage des groupes familiaux</p>
          <pre class="mt-2 text-xs overflow-auto bg-gray-100 p-2 rounded">${error.message}</pre>
        </div>
      `
      this.familiesPanelTarget.classList.remove('hidden')
    }
  }

  // Méthode pour masquer le panneau des familles
  hideFamiliesPanel() {
    if (this.hasFamiliesPanelTarget) {
      this.familiesPanelTarget.classList.add('hidden')
    }
  }

  // Méthode pour se concentrer sur une famille spécifique
  focusOnFamily(event) {
    if (!this.graph || !this.sigma) return
    
    // Obtenir l'index de la famille depuis l'attribut data
    const familyIndex = parseInt(event.currentTarget.dataset.familyIndex, 10)
    
    // Récupérer les données des familles
    const families = this.identifyFamilyClusters()
    
    // Vérifier que l'index est valide
    if (isNaN(familyIndex) || familyIndex < 0 || familyIndex >= families.length) {
      console.warn(`Invalid family index: ${familyIndex}`)
      return
    }
    
    const family = families[familyIndex]
    
    // Désélectionner tous les nœuds actuels
    this.clearSelection()
    
    // Sélectionner tous les membres de cette famille
    family.members.forEach(memberId => {
      this.selectedNodes.add(memberId)
      this.graph.setNodeAttribute(memberId, 'color', this.nodeStyles.selected.color)
      this.graph.setNodeAttribute(memberId, 'highlighted', true)
    })
    
    // Mettre en évidence les connexions entre ces membres
    this.highlightConnectionsBetweenSelected()
    
    // Se centrer sur le membre central ou le centre de gravité de la famille
    if (family.central_member) {
      this.centerOnNode(family.central_member)
    } else if (family.members.length > 0) {
      // Calculer le centre de gravité
      let sumX = 0, sumY = 0, count = 0
      
      family.members.forEach(memberId => {
        const attributes = this.graph.getNodeAttributes(memberId)
        if (attributes) {
          sumX += attributes.x
          sumY += attributes.y
          count++
        }
      })
      
      if (count > 0) {
        const centerX = sumX / count
        const centerY = sumY / count
        
        // Animer la caméra
        const camera = this.sigma.getCamera()
        camera.animate({ x: centerX, y: centerY, ratio: 0.8 }, { duration: 500 })
      }
    }
    
    // Mettre à jour les informations de sélection
    this.updateSelectionInfo()
    this.sigma.refresh()
  }

  // Méthode pour sélectionner un nœud spécifique
  selectNode(event) {
    if (!this.graph || !this.sigma) return
    
    const nodeId = event.currentTarget.dataset.nodeId
    
    if (!this.graph.hasNode(nodeId)) {
      console.warn(`Node ${nodeId} not found in graph`)
      return
    }
    
    // Simuler un clic sur le nœud
    this.handleNodeClick({ node: nodeId })
    
    // Centrer sur le nœud
    this.centerOnNode(nodeId)
  }

  ensureContainerDimensions() {
    const container = this.containerTarget
    const windowHeight = window.innerHeight
    
    // Dimensions optimales pour le conteneur
    const minHeight = 300 // px
    const maxHeight = Math.floor(windowHeight * 0.8) // 80% de la hauteur de la fenêtre
    const optimalHeight = Math.max(minHeight, Math.min(500, maxHeight))
    
    // Appliquer les dimensions
    container.style.height = `${optimalHeight}px`
    container.style.width = '100%'
    
    // Observer les changements de taille
    this.resizeObserver = new ResizeObserver(() => {
      if (this.sigma) this.sigma.refresh()
    })
    
    this.resizeObserver.observe(container)
  }

  initializeControls() {
    // Créer les contrôles du graphe s'ils n'existent pas déjà
    if (this.containerTarget.parentNode.querySelector('.graph-controls')) return
    
    const controls = document.createElement('div')
    controls.classList.add('graph-controls', 'flex', 'items-center', 'gap-2', 'p-2', 'mb-2', 'border', 'rounded', 'bg-gray-50')
    
    controls.innerHTML = `
      <div class="flex items-center gap-1">
        <button data-action="click->graph#zoomIn" class="p-1 rounded hover:bg-gray-200" title="Zoom in">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            <line x1="11" y1="8" x2="11" y2="14"></line>
            <line x1="8" y1="11" x2="14" y2="11"></line>
          </svg>
        </button>
        <button data-action="click->graph#zoomOut" class="p-1 rounded hover:bg-gray-200" title="Zoom out">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            <line x1="8" y1="11" x2="14" y2="11"></line>
          </svg>
        </button>
        <button data-action="click->graph#resetView" class="p-1 rounded hover:bg-gray-200" title="Reset view">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0z"></path>
            <path d="M12 7v5l3 3"></path>
          </svg>
        </button>
      </div>
      
      <div class="flex items-center gap-2 ml-4">
        <button data-action="click->graph#toggleLayoutAnimation" class="px-2 py-1 text-sm border rounded hover:bg-gray-200">
          <span>Run Layout</span>
        </button>
        <button data-action="click->graph#toggleViewMode" class="px-2 py-1 text-sm border rounded hover:bg-gray-200">
          <span>Mode: Default</span>
        </button>
        <button data-action="click->graph#toggleStats" class="px-2 py-1 text-sm border rounded hover:bg-gray-200">
          <span>Show Stats</span>
        </button>
      </div>
    `
    
    this.containerTarget.parentNode.insertBefore(controls, this.containerTarget)
  }

  initializeSigma() {
    // Créer l'instance graphology
    this.graph = new Graph()
    
    // Initialiser Sigma pour le rendu visuel
    this.sigma = new Sigma(this.graph, this.containerTarget, {
      allowInvalidContainer: true,
      nodeProgramClasses: {
        image: createNodeImageProgram(),
      },
      renderEdgeLabels: true,
      labelRenderedSizeThreshold: 6,
      labelDensity: 0.8,
      labelGridCellSize: 60,
      labelFont: 'Lato, sans-serif',
      zIndex: true
    })
    
    console.log("Sigma initialized")
  }

  loadGraphData() {
    const graphId = this.element.dataset.graphId
    const graphProject = this.element.dataset.graphProject
    
    if (!graphId) {
      this.showError("Graph ID is required")
      return
    }
  
    const filters = this.getActiveFilters()
    this.showLoading()
    //console.log("Indicateur de chargement affiché")
  
    // Utiliser l'API Fetch avec timeout
    const controller = new AbortController()
    const timeoutId = setTimeout(() => {
      console.warn("Timeout du chargement du graphe")
      controller.abort()
    }, 30000) // 30 secondes timeout
    
    fetch(chemin(`/projects/${graphProject}/graphs/${graphId}.json?${filters}`), {
      signal: controller.signal
    })
      .then(response => {
        clearTimeout(timeoutId)
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`)
        }
        return response.json()
      })
      .then(data => {
        if (!this.validateData(data)) {
          throw new Error('Invalid data format: missing nodes or edges')
        }

        // Permet d'afficher un message si le format de données est KO
        if (!this.validateData(data)) {
          console.error("Format de données invalide", data)
          throw new Error('Format de données invalide: nœuds ou arêtes manquants')
        }
        
        // Chargement progressif du graphe
        this.progressiveGraphLoading(data)
      })
      .catch(error => {
        console.error('Error loading graph data:', error)
        this.showError(error.message)
      })
  }
  
  validateData(data) {
    // Vérifier que les données contiennent des nœuds et arêtes valides
    return data && 
           Array.isArray(data.nodes) && 
           Array.isArray(data.edges) && 
           data.nodes.length > 0;
  }
  
  progressiveGraphLoading(data) {
    this.graph.clear();
    this.selectedNodes.clear();
    
    // Paramètres pour le chargement progressif
    const BATCH_SIZE = 50;
    const nodeCount = data.nodes.length;
    const edgeCount = data.edges.length;
    let processedCount = 0;
    
    // Montrer un indicateur de progression
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.textContent = `Chargement 0/${nodeCount + edgeCount} éléments...`;
      this.loadingIndicatorTarget.classList.remove('hidden');
    }
    
    // Utiliser requestAnimationFrame pour ne pas bloquer le thread principal
    const processNextBatch = (startIndex, isProcessingNodes) => {
      return new Promise(resolve => {
        requestAnimationFrame(() => {
          const collection = isProcessingNodes ? data.nodes : data.edges;
          const endIndex = Math.min(startIndex + BATCH_SIZE, collection.length);
          
          for (let i = startIndex; i < endIndex; i++) {
            const item = collection[i];
            if (isProcessingNodes) {
              this.addNode(item);
            } else {
              this.addEdge(item);
            }
            processedCount++;
          }
          
          // Mettre à jour l'indicateur de progression
          if (this.hasLoadingIndicatorTarget) {
            this.loadingIndicatorTarget.textContent = `Chargement ${processedCount}/${nodeCount + edgeCount} éléments...`;
          }
          
          resolve(endIndex);
        });
      });
    };
    
    // Fonction récursive pour traiter les nœuds
    const processNodes = async (startIndex) => {
      const nextIndex = await processNextBatch(startIndex, true);
      if (nextIndex < nodeCount) {
        return processNodes(nextIndex);
      }
      return processEdges(0);
    };
    
    // Fonction récursive pour traiter les arêtes
    const processEdges = async (startIndex) => {
      const nextIndex = await processNextBatch(startIndex, false);
      if (nextIndex < edgeCount) {
        return processEdges(nextIndex);
      }
      return this.finalizeGraph();
    };
    
    // Démarrer le traitement
    processNodes(0);
  }
  
  addNode(node) {
    const { nodeSize } = this.calculateDynamicSizes();
    
    if (!this.graph.hasNode(node.id)) {
      // S'assurer que le nœud a un type valide
      const nodeType = node.type || 'image';  // Utiliser 'image' comme type par défaut
      
      // Ajouter des propriétés par défaut si nécessaires
      const nodeData = {
        ...node,
        type: nodeType,
        size: nodeSize * (node.sizeFactor || 1),
        // S'assurer qu'il y a une image pour les nœuds de type 'image'
        image: node.image,
        color: node.color || this.getDefaultColorForNode(node),
        x: node.x || Math.random() * 10 - 5,
        y: node.y || Math.random() * 10 - 5
      };
      
      this.graph.addNode(node.id, nodeData);
    }
  }
  
  getDefaultColorForNode(node) {
    // Déterminer la couleur en fonction du type de nœud
    const nodeId = String(node.id)
    if (nodeId.startsWith('city_')) {
      return this.nodeStyles.city.color
    }
    return this.nodeStyles.person.color
  }
  
  addEdge(edge) {
    const { edgeSize } = this.calculateDynamicSizes()
    
    // Vérifier que les nœuds source et cible existent
    if (!this.graph.hasNode(edge.source) || !this.graph.hasNode(edge.target)) {
      console.warn(`Cannot add edge ${edge.id}: missing source or target node`)
      return
    }
    
    if (!this.graph.hasEdge(edge.id)) {
      const edgeData = {
        ...edge,
        size: edgeSize * (edge.sizeFactor || 1),
        type: edge.type || 'arrow',
        color: edge.color || '#999999'
      }
      
      this.graph.addEdgeWithKey(edge.id, edge.source, edge.target, edgeData)
    }
  }
  
  finalizeGraph() {
    // Initialiser les positions des nœuds en grille
    this.initializeNodePositions()
    
    // Appliquer le layout initial
    this.applyLayout()
    
    // Rafraîchir le rendu
    this.sigma.refresh()
    
    // Masquer l'indicateur de chargement
    this.hideLoading()
    
    console.log(`Graph loaded with ${this.graph.order} nodes and ${this.graph.size} edges`)
  }

  initializeNodePositions() {
    const totalNodes = this.graph.order
    const gridSize = Math.ceil(Math.sqrt(totalNodes))
    const spacing = 5  // Espacement initial de la grille
    
    let index = 0
    this.graph.forEachNode((nodeId) => {
      const row = Math.floor(index / gridSize)
      const col = index % gridSize
      
      // Calculer la position en grille
      const x = (col - gridSize/2) * spacing
      const y = (row - gridSize/2) * spacing
      
      // Ajouter un léger décalage aléatoire pour éviter les superpositions parfaites
      const jitter = () => (Math.random() - 0.5) * spacing * 0.2
      
      this.graph.setNodeAttribute(nodeId, "x", x + jitter())
      this.graph.setNodeAttribute(nodeId, "y", y + jitter())
      
      index++
    })
  }

  applyLayout() {
    // Appliquer ForceAtlas2 avec un nombre limité d'itérations
    forceAtlas2.assign(this.graph, {
      iterations: this.layoutSettings.iterations,
      settings: this.layoutSettings.settings
    })
  }

  startLayout() {
    if (this.layoutTimeout) {
      clearTimeout(this.layoutTimeout)
    }
    
    // Fonction pour exécuter une étape du layout
    const runLayoutStep = () => {
      if (!this.layoutRunning) return
      
      forceAtlas2.assign(this.graph, {
        iterations: 1,
        settings: this.layoutSettings.settings
      })
      
      this.sigma.refresh()
      
      // Planifier la prochaine étape
      this.layoutTimeout = setTimeout(runLayoutStep, 10)
    }
    
    this.layoutRunning = true
    runLayoutStep()
  }
  
  stopLayout() {
    this.layoutRunning = false
    if (this.layoutTimeout) {
      clearTimeout(this.layoutTimeout)
      this.layoutTimeout = null
    }
  }

  getActiveFilters() {
    // Collecter les filtres actifs à partir des éléments cochés
    if (!this.hasFilterTarget) return ''
    
    return this.filterTargets
      .map(filter => `${filter.name}=${filter.checked}`)
      .join('&')
  }

  showLoading() {
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.classList.remove('hidden');
      this.loadingIndicatorTarget.classList.add('flex');
    } else {
      // Créer un indicateur fallback si la cible n'existe pas
      const loadingIndicator = document.createElement('div');
      loadingIndicator.classList.add('loading-indicator', 'absolute', 'inset-0', 'flex', 'items-center', 'justify-center', 'bg-white', 'bg-opacity-90', 'z-50');
      
      loadingIndicator.innerHTML = `
        <div class="text-center">
          <div class="inline-block w-10 h-10 border-t-4 border-b-4 border-blue-600 rounded-full animate-spin"></div>
          <p class="mt-2 text-gray-700">Chargement du graphe...</p>
        </div>
      `;
      
      this.containerTarget.style.position = 'relative';
      this.containerTarget.appendChild(loadingIndicator);
    }
  }
  
  hideLoading() {
    if (this.hasLoadingIndicatorTarget) {
      this.loadingIndicatorTarget.classList.add('hidden')
    } else {
      // Supprimer l'indicateur de chargement si la cible n'existe pas
      const loadingIndicator = this.containerTarget.querySelector('.loading-indicator')
      if (loadingIndicator) {
        this.containerTarget.removeChild(loadingIndicator)
      }
    }
  }

  showError(message) {
    console.error("Erreur détectée:", message || "Erreur inconnue");
    
    // Ne pas afficher d'erreur si nous avons déjà chargé des nœuds
    if (this.graph && this.graph.order > 0) {
      console.log("Le graphe contient déjà des nœuds, message d'erreur ignoré");
      return;
    }
    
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
    
    errorElement.innerHTML = `
      <div style="background-color: #FEE2E2; padding: 1rem 1.5rem; border-radius: 0.5rem; max-width: 26rem; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); text-align: center;">
        <svg style="margin: 0 auto 0.75rem; height: 3rem; width: 3rem; color: #EF4444;" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
        </svg>
        <h3 style="margin-bottom: 0.5rem; font-size: 1.125rem; font-weight: 600; color: #991B1B;">Erreur de chargement</h3>
        <p style="margin-bottom: 1rem; color: #B91C1C;">${message || 'Une erreur est survenue lors du chargement du graphe'}</p>
        <button class="retry-button" style="background-color: #EF4444; color: white; font-weight: 500; padding: 0.5rem 1rem; border-radius: 0.375rem; border: none; cursor: pointer;">
          Réessayer
        </button>
      </div>
    `;
    
    // Ajouter au conteneur
    this.containerTarget.appendChild(errorElement);
    
    // Ajouter l'écouteur d'événement pour le bouton
    const retryButton = errorElement.querySelector('.retry-button');
    retryButton.addEventListener('click', () => {
      // Supprimer l'erreur avant de réessayer
      if (this.containerTarget.contains(errorElement)) {
        this.containerTarget.removeChild(errorElement);
      }
      this.refreshGraph();
    });
    
    // Masquer l'indicateur de chargement
    this.hideLoading();
  }

  addEventListeners() {
    // Ajouter les écouteurs d'événements pour le graphe
    this.sigma.on('clickNode', this.handleNodeClick.bind(this))
    this.sigma.on('clickEdge', this.handleEdgeClick.bind(this))
    this.sigma.on('enterNode', this.handleNodeEnter.bind(this))
    this.sigma.on('leaveNode', this.handleNodeLeave.bind(this))
    
    // Ajouter l'écouteur pour la recherche si la cible existe
    if (this.hasSearchTarget) {
      this.searchTarget.addEventListener('input', this.handleSearch.bind(this))
    }
    
    // Ajouter des écouteurs pour les filtres
    if (this.hasFilterTarget) {
      this.filterTargets.forEach(filter => {
        filter.addEventListener('change', this.refreshGraph.bind(this))
      })
    }
  }

  handleNodeClick(event) {
    const nodeId = event.node
    const attributes = this.graph.getNodeAttributes(nodeId)
    
    // Basculer la sélection
    if (this.selectedNodes.has(nodeId)) {
      this.selectedNodes.delete(nodeId)
      this.graph.setNodeAttribute(nodeId, 'color', this.getDefaultColorForNode(attributes))
      this.graph.setNodeAttribute(nodeId, 'highlighted', false)
    } else {
      this.selectedNodes.add(nodeId)
      this.graph.setNodeAttribute(nodeId, 'color', this.nodeStyles.selected.color)
      this.graph.setNodeAttribute(nodeId, 'highlighted', true)
    }
    
    this.sigma.refresh()
    
    // Afficher les détails du nœud
    if (this.hasNodeDetailsTarget) {
      this.nodeDetailsTarget.innerHTML = this.formatNodeDetails(attributes)
      this.nodeDetailsTarget.classList.remove('hidden')
    } else {
      this.showNodeModal(attributes)
    }
    
    // Si plusieurs nœuds sont sélectionnés, afficher les connexions entre eux
    if (this.selectedNodes.size > 1) {
      this.highlightConnectionsBetweenSelected()
    }
  }

  handleEdgeClick(event) {
    const edgeId = event.edge
    const attributes = this.graph.getEdgeAttributes(edgeId)
    const sourceAttributes = this.graph.getNodeAttributes(attributes.source)
    const targetAttributes = this.graph.getNodeAttributes(attributes.target)
    
    // Afficher les informations sur la relation
    const edgeDetails = {
      ...attributes,
      sourceLabel: sourceAttributes.label,
      targetLabel: targetAttributes.label
    }
    
    this.showEdgeModal(edgeDetails)
  }

  handleNodeEnter(event) {
    const nodeId = event.node
    
    // Ne pas survoler les nœuds déjà sélectionnés
    if (this.selectedNodes.has(nodeId)) return
    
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
        this.graph.setNodeAttribute(otherNodeId, 'highlighted', true)
      }
    })
    
    this.sigma.refresh()
  }

  handleNodeLeave(event) {
    const nodeId = event.node
    
    // Réinitialiser l'état survolé
    this.hoveredNode = null
    
    // Ne pas modifier les nœuds sélectionnés
    if (this.selectedNodes.has(nodeId)) return
    
    // Réinitialiser la surbrillance
    this.graph.setNodeAttribute(nodeId, 'highlighted', false)
    
    // Réinitialiser les arêtes et nœuds voisins
    this.graph.forEachEdge((edgeId, attributes) => {
      if (attributes.source === nodeId || attributes.target === nodeId) {
        this.graph.setEdgeAttribute(edgeId, 'highlighted', false)
        
        const otherNodeId = attributes.source === nodeId ? attributes.target : attributes.source
        // Ne pas modifier les nœuds sélectionnés
        if (!this.selectedNodes.has(otherNodeId)) {
          this.graph.setNodeAttribute(otherNodeId, 'highlighted', false)
        }
      }
    })
    
    this.sigma.refresh()
  }

  handleSearch(event) {
    const searchTerm = event.target.value.toLowerCase().trim()
    
    // Si le terme de recherche est vide, afficher tous les nœuds
    if (searchTerm === '') {
      this.graph.forEachNode((nodeId) => {
        this.graph.setNodeAttribute(nodeId, 'hidden', false)
      })
      this.sigma.refresh()
      return
    }
    
    // Cacher les nœuds qui ne correspondent pas à la recherche
    this.graph.forEachNode((nodeId, attributes) => {
      const label = attributes.label ? attributes.label.toLowerCase() : ''
      const matches = label.includes(searchTerm)
      this.graph.setNodeAttribute(nodeId, 'hidden', !matches)
      
      // Si le nœud correspond, le mettre en surbrillance
      if (matches) {
        this.graph.setNodeAttribute(nodeId, 'highlighted', true)
      } else {
        // Ne pas modifier les nœuds sélectionnés
        if (!this.selectedNodes.has(nodeId)) {
          this.graph.setNodeAttribute(nodeId, 'highlighted', false)
        }
      }
    })
    
    this.sigma.refresh()
  }

  refreshGraph() {
    this.loadGraphData()
  }

  formatNodeDetails(attributes) {
    // Formatter les détails du nœud pour l'affichage
    const isCity = String(attributes.id).startsWith('city_')
    
    const title = isCity 
      ? `<h3 class="text-lg font-bold mb-2">Ville: ${attributes.label}</h3>`
      : `<h3 class="text-lg font-bold mb-2">Personne: ${attributes.label}</h3>`
      
    // Filtrer les attributs techniques
    const technicalAttrs = ['x', 'y', 'size', 'color', 'highlighted', 'hidden', 'type', 'image']
    const displayAttrs = Object.entries(attributes)
      .filter(([key]) => !technicalAttrs.includes(key) && key !== 'label' && key !== 'id')
      
    // Générer la liste des attributs
    const attrList = displayAttrs.length > 0
      ? `<ul class="mt-2 space-y-1">
          ${displayAttrs.map(([key, value]) => `
            <li class="text-sm">
              <span class="font-medium">${this.formatAttributeName(key)}:</span>
              <span>${value}</span>
            </li>
          `).join('')}
         </ul>`
      : '<p class="text-sm text-gray-500 mt-2">Aucune information supplémentaire disponible</p>'
      
    // Ajouter des boutons d'action
    const actionButtons = `
      <div class="mt-4 flex space-x-2">
        <button data-action="click->graph#centerOnNode" data-node-id="${attributes.id}" 
                class="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200">
          Centrer sur ce nœud
        </button>
        ${isCity ? '' : `
          <button data-action="click->graph#showConnections" data-node-id="${attributes.id}"
                  class="px-2 py-1 text-xs bg-green-100 text-green-700 rounded hover:bg-green-200">
            Afficher les relations
          </button>
        `}
      </div>
    `
    
    return `
      <div class="p-4 bg-white rounded shadow border">
        ${title}
        ${attrList}
        ${actionButtons}
      </div>
    `
  }

  formatAttributeName(key) {
    // Formatter les noms d'attributs pour l'affichage
    return key
      .replace(/_/g, ' ')
      .replace(/\b\w/g, l => l.toUpperCase())
  }

  showNodeModal(attributes) {
    const modal = document.createElement('div')
    modal.classList.add('fixed', 'inset-0', 'z-50', 'flex', 'items-center', 'justify-center', 'bg-black', 'bg-opacity-50')
    
    // Filtrer les attributs techniques
    const technicalAttrs = ['x', 'y', 'size', 'color', 'highlighted', 'hidden', 'type', 'image']
    const displayAttrs = Object.entries(attributes)
      .filter(([key]) => !technicalAttrs.includes(key) && key !== 'label')
    
    modal.innerHTML = `
      <div class="bg-white rounded-lg shadow-lg p-6 max-w-md w-full mx-4">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-bold">${attributes.label}</h3>
          <button class="modal-close p-1 rounded-full hover:bg-gray-200">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/>
            </svg>
          </button>
        </div>
        
        <div class="mb-4">
          ${displayAttrs.length > 0 ? `
            <ul class="divide-y">
              ${displayAttrs.map(([key, value]) => `
                <li class="py-2">
                  <span class="font-medium">${this.formatAttributeName(key)}:</span>
                  <span class="text-gray-700">${value}</span>
                </li>
              `).join('')}
            </ul>
          ` : '<p class="text-gray-500">Aucune information supplémentaire disponible</p>'}
        </div>
        
        <div class="flex justify-end gap-2 mt-4">
          <button class="modal-action-center px-3 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200" data-node-id="${attributes.id}">
            Centrer sur ce nœud
          </button>
          <button class="modal-close px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200">
            Fermer
          </button>
        </div>
      </div>
    `
    
    document.body.appendChild(modal)
    
    // Ajouter les écouteurs d'événements pour les boutons
    modal.querySelector('.modal-close').addEventListener('click', () => {
      document.body.removeChild(modal)
    })
    
    modal.querySelector('.modal-action-center').addEventListener('click', (event) => {
      const nodeId = event.target.dataset.nodeId
      this.centerOnNode(nodeId)
      document.body.removeChild(modal)
    })
    
    // Fermer la modale en cliquant à l'extérieur
    modal.addEventListener('click', (event) => {
      if (event.target === modal) {
        document.body.removeChild(modal)
      }
    })
  }
  
  showEdgeModal(attributes) {
    const modal = document.createElement('div')
    modal.classList.add('fixed', 'inset-0', 'z-50', 'flex', 'items-center', 'justify-center', 'bg-black', 'bg-opacity-50')
    
    modal.innerHTML = `
      <div class="bg-white rounded-lg shadow-lg p-6 max-w-md w-full mx-4">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-bold">Relation</h3>
          <button class="modal-close p-1 rounded-full hover:bg-gray-200">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/>
            </svg>
          </button>
        </div>
        
        <div class="mb-4">
          <div class="flex items-center justify-between mb-4 p-2 bg-gray-50 rounded">
            <div class="text-center">
              <div class="font-medium">${attributes.sourceLabel || 'Source'}</div>
              <div class="text-sm text-gray-500">Source</div>
            </div>
            
            <div class="flex-1 text-center">
              <div class="font-medium text-blue-600">${attributes.label || attributes.type || 'Relation'}</div>
              <div class="text-xs">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mx-auto" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z" clip-rule="evenodd"/>
                </svg>
              </div>
            </div>
            
            <div class="text-center">
              <div class="font-medium">${attributes.targetLabel || 'Cible'}</div>
              <div class="text-sm text-gray-500">Cible</div>
            </div>
          </div>
          
          <ul class="divide-y">
            ${Object.entries(attributes)
              .filter(([key]) => !['source', 'target', 'label', 'sourceLabel', 'targetLabel', 'type', 'color', 'size', 'hidden', 'highlighted'].includes(key))
              .map(([key, value]) => `
                <li class="py-2">
                  <span class="font-medium">${this.formatAttributeName(key)}:</span>
                  <span class="text-gray-700">${value}</span>
                </li>
              `).join('')}
          </ul>
        </div>
        
        <div class="flex justify-end mt-4">
          <button class="modal-close px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200">
            Fermer
          </button>
        </div>
      </div>
    `
    
    document.body.appendChild(modal)
    
    // Ajouter l'écouteur d'événement pour fermer
    modal.querySelector('.modal-close').addEventListener('click', () => {
      document.body.removeChild(modal)
    })
    
    // Fermer la modale en cliquant à l'extérieur
    modal.addEventListener('click', (event) => {
      if (event.target === modal) {
        document.body.removeChild(modal)
      }
    })
  }
  
  centerOnNode(nodeId) {
    // Vérifier si le nodeId est un objet d'événement
    if (typeof nodeId === 'object' && nodeId.currentTarget) {
      nodeId = nodeId.currentTarget.dataset.nodeId
    }
    
    if (!this.graph.hasNode(nodeId)) {
      console.warn(`Node ${nodeId} not found in graph`)
      return
    }
    
    const nodePosition = this.sigma.getNodeDisplayData(nodeId)
    
    if (!nodePosition) {
      console.warn(`Display data for node ${nodeId} not found`)
      return
    }
    
    // Animer la caméra pour centrer sur le nœud
    const camera = this.sigma.getCamera()
    camera.animate(
      { x: nodePosition.x, y: nodePosition.y, ratio: 0.5 },
      { duration: 500 }
    )
  }
  
  highlightConnectionsBetweenSelected() {
    // Réinitialiser d'abord toutes les arêtes
    this.graph.forEachEdge((edgeId) => {
      this.graph.setEdgeAttribute(edgeId, 'highlighted', false)
      this.graph.setEdgeAttribute(edgeId, 'color', '#999999')
    })
    
    // Mettre en évidence les connexions entre les nœuds sélectionnés
    const selectedArray = Array.from(this.selectedNodes)
    
    // Pour chaque paire de nœuds sélectionnés
    for (let i = 0; i < selectedArray.length; i++) {
      for (let j = i + 1; j < selectedArray.length; j++) {
        const source = selectedArray[i]
        const target = selectedArray[j]
        
        // Chercher les arêtes directes entre ces nœuds
        this.graph.forEachEdge((edgeId, attributes) => {
          if ((attributes.source === source && attributes.target === target) ||
              (attributes.source === target && attributes.target === source)) {
            this.graph.setEdgeAttribute(edgeId, 'highlighted', true)
            this.graph.setEdgeAttribute(edgeId, 'color', '#FFD700') // Or
          }
        })
        
        // Chercher également les chemins indirects entre ces nœuds (max 2 sauts)
        this.findIndirectPaths(source, target, 2)
      }
    }
    
    this.sigma.refresh()
  }
  
  findIndirectPaths(source, target, maxDepth = 2) {
    // Implémenter un algorithme simple BFS pour trouver des chemins courts
    if (!this.graph.hasNode(source) || !this.graph.hasNode(target)) return
    
    const visited = new Set([source])
    const queue = [[source, []]] // [node, path]
    
    while (queue.length > 0) {
      const [currentNode, path] = queue.shift()
      
      // Pour chaque voisin
      this.graph.forEachNeighbor(currentNode, (neighbor, attributes) => {
        if (visited.has(neighbor)) return
        
        // Trouver l'ID de l'arête entre ces nœuds
        let edgeId = null
        this.graph.forEachEdge((id, attrs) => {
          if ((attrs.source === currentNode && attrs.target === neighbor) ||
              (attrs.source === neighbor && attrs.target === currentNode)) {
            edgeId = id
          }
        })
        
        // Si c'est notre cible, nous avons trouvé un chemin
        if (neighbor === target) {
          if (edgeId) {
            const newPath = [...path, edgeId]
            
            // Mettre en évidence ce chemin
            newPath.forEach(id => {
              this.graph.setEdgeAttribute(id, 'highlighted', true)
              this.graph.setEdgeAttribute(id, 'color', '#90EE90') // Vert clair
            })
          }
          return
        }
        
        // Si nous n'avons pas atteint la profondeur maximale, continuer
        if (path.length < maxDepth - 1) {
          visited.add(neighbor)
          queue.push([neighbor, edgeId ? [...path, edgeId] : path])
        }
      })
    }
  }
  
  toggleLayoutAnimation() {
    // Basculer l'animation du layout
    if (this.layoutRunning) {
      this.stopLayout()
      document.querySelector('.graph-controls button:nth-child(1) span').textContent = 'Run Layout'
    } else {
      this.startLayout()
      document.querySelector('.graph-controls button:nth-child(1) span').textContent = 'Stop Layout'
    }
  }
  
  toggleViewMode() {
    // Basculer entre les différents modes d'affichage
    const modes = ['default', 'highlight', 'clusters']
    const currentIndex = modes.indexOf(this.viewMode)
    this.viewMode = modes[(currentIndex + 1) % modes.length]
    
    document.querySelector('.graph-controls button:nth-child(2) span').textContent = `Mode: ${this.viewMode.charAt(0).toUpperCase() + this.viewMode.slice(1)}`
    
    this.applyViewMode()
  }
  
  applyViewMode() {
    switch (this.viewMode) {
      case 'default':
        this.resetNodeStyles()
        break
      case 'highlight':
        this.highlightConnectedComponents()
        break
      case 'clusters':
        this.colorNodesByFamily()
        break
    }
    
    this.sigma.refresh()
  }
  
  resetNodeStyles() {
    // Réinitialiser tous les styles des nœuds
    this.graph.forEachNode((nodeId, attributes) => {
      const isSelected = this.selectedNodes.has(nodeId)
      
      if (!isSelected) {
        const isCity = String(nodeId).startsWith('city_')
        const defaultColor = isCity ? this.nodeStyles.city.color : this.nodeStyles.person.color
        
        this.graph.setNodeAttribute(nodeId, 'color', defaultColor)
        this.graph.setNodeAttribute(nodeId, 'highlighted', false)
      }
    })
    
    // Réinitialiser toutes les arêtes
    this.graph.forEachEdge((edgeId) => {
      this.graph.setEdgeAttribute(edgeId, 'color', '#999999')
      this.graph.setEdgeAttribute(edgeId, 'highlighted', false)
    })
  }
  
  highlightConnectedComponents() {
    // Identifier et colorer les composants connectés
    const components = this.findConnectedComponents()
    const colorPalette = [
      '#4285F4', '#EA4335', '#FBBC05', '#34A853', // Google colors
      '#00ACC1', '#AB47BC', '#FF7043', '#9E9E9E', // Material design
      '#5C6BC0', '#26A69A', '#EC407A', '#7CB342'  // More material design
    ]
    
    // Colorer chaque composant
    components.forEach((nodes, index) => {
      const color = colorPalette[index % colorPalette.length]
      
      nodes.forEach(nodeId => {
        if (!this.selectedNodes.has(nodeId)) {
          this.graph.setNodeAttribute(nodeId, 'color', color)
        }
      })
      
      // Colorer les arêtes à l'intérieur de ce composant
      this.graph.forEachEdge((edgeId, attributes) => {
        if (nodes.includes(attributes.source) && nodes.includes(attributes.target)) {
          this.graph.setEdgeAttribute(edgeId, 'color', color)
        }
      })
    })
  }
  
  findConnectedComponents() {
    // Algorithme pour trouver les composants connectés
    const visited = new Set()
    const components = []
    
    this.graph.forEachNode((nodeId) => {
      if (!visited.has(nodeId)) {
        const component = []
        this.exploreComponent(nodeId, visited, component)
        components.push(component)
      }
    })
    
    return components
  }
  
  exploreComponent(startNodeId, visited, component) {
    const queue = [startNodeId]
    visited.add(startNodeId)
    component.push(startNodeId)
    
    while (queue.length > 0) {
      const nodeId = queue.shift()
      
      this.graph.forEachNeighbor(nodeId, (neighborId) => {
        if (!visited.has(neighborId)) {
          visited.add(neighborId)
          component.push(neighborId)
          queue.push(neighborId)
        }
      })
    }
  }
  
  colorNodesByFamily() {
    // Colorer les nœuds par groupe familial (en se basant sur les types de relations)
    const families = this.identifyFamilies()
    const colorPalette = [
      '#8BC34A', '#FFC107', '#03A9F4', '#E91E63', // Material design
      '#673AB7', '#FF5722', '#009688', '#607D8B', // More material design
      '#3F51B5', '#CDDC39', '#00BCD4', '#9C27B0'  // Even more material design
    ]
    
    // Colorer chaque famille
    families.forEach((members, index) => {
      const color = colorPalette[index % colorPalette.length]
      
      members.forEach(nodeId => {
        if (!this.selectedNodes.has(nodeId)) {
          this.graph.setNodeAttribute(nodeId, 'color', color)
        }
      })
    })
  }
  
  identifyFamilies() {
    // Identifier les familles en se basant sur les relations de type parent-enfant
    const families = []
    const assignedNodes = new Set()
    
    // Trouver les relations parent-enfant
    const parentChildEdges = []
    this.graph.forEachEdge((edgeId, attributes) => {
      if (attributes.label === 'parent_child' || attributes.type === 'parent_child') {
        parentChildEdges.push(attributes)
      }
    })
    
    // Regrouper par nœud source (parent)
    const parentToChildren = {}
    parentChildEdges.forEach(edge => {
      if (!parentToChildren[edge.source]) {
        parentToChildren[edge.source] = []
      }
      parentToChildren[edge.source].push(edge.target)
    })
    
    // Créer des familles à partir des relations parent-enfant
    Object.entries(parentToChildren).forEach(([parent, children]) => {
      if (!assignedNodes.has(parent)) {
        const family = [parent, ...children]
        
        // Ajouter les conjoints aux familles
        this.graph.forEachEdge((edgeId, attributes) => {
          if ((attributes.label === 'spouse' || attributes.type === 'spouse') &&
              (attributes.source === parent || attributes.target === parent)) {
            const spouse = attributes.source === parent ? attributes.target : attributes.source
            family.push(spouse)
          }
        })
        
        // Marquer tous les membres comme assignés
        family.forEach(member => {
          assignedNodes.add(member)
        })
        
        families.push(family)
      }
    })
    
    // Ajouter les nœuds restants comme familles séparées
    this.graph.forEachNode((nodeId) => {
      if (!assignedNodes.has(nodeId) && !String(nodeId).startsWith('city_')) {
        families.push([nodeId])
        assignedNodes.add(nodeId)
      }
    })
    
    return families
  }
  
  toggleStats() {
    if (this.hasStatsPanelTarget) {
      const isHidden = this.statsPanelTarget.classList.contains('hidden')
      
      if (isHidden) {
        this.calculateGraphStats()
        this.statsPanelTarget.classList.remove('hidden')
        document.querySelector('.graph-controls button:nth-child(3) span').textContent = 'Hide Stats'
      } else {
        this.statsPanelTarget.classList.add('hidden')
        document.querySelector('.graph-controls button:nth-child(3) span').textContent = 'Show Stats'
      }
    } else {
      this.showStatsModal()
    }
  }
  
  calculateGraphStats() {
    // Calculer diverses statistiques sur le graphe
    const stats = {
      nodes: this.graph.order,
      edges: this.graph.size,
      density: this.calculateDensity(),
      components: this.findConnectedComponents().length,
      maxDegree: this.calculateMaxDegree(),
      avgDegree: this.calculateAverageDegree(),
      familyCount: this.identifyFamilies().length,
      citiesCount: this.countCities(),
      relationTypes: this.countRelationTypes()
    }
    
    // Si la cible est disponible, mettre à jour le panneau
    if (this.hasStatsPanelTarget) {
      this.updateStatsPanel(stats)
    }
    
    return stats
  }
  
  updateStatsPanel(stats) {
    this.statsPanelTarget.innerHTML = `
      <div class="p-4 bg-white rounded shadow border">
        <h3 class="text-lg font-bold mb-3">Statistiques du graphe</h3>
        
        <div class="grid grid-cols-2 gap-4">
          <div>
            <p class="font-medium">Nœuds: <span class="font-normal">${stats.nodes}</span></p>
            <p class="font-medium">Arêtes: <span class="font-normal">${stats.edges}</span></p>
            <p class="font-medium">Densité: <span class="font-normal">${stats.density.toFixed(4)}</span></p>
            <p class="font-medium">Composants: <span class="font-normal">${stats.components}</span></p>
          </div>
          
          <div>
            <p class="font-medium">Degré max: <span class="font-normal">${stats.maxDegree}</span></p>
            <p class="font-medium">Degré moyen: <span class="font-normal">${stats.avgDegree.toFixed(2)}</span></p>
            <p class="font-medium">Familles: <span class="font-normal">${stats.familyCount}</span></p>
            <p class="font-medium">Villes: <span class="font-normal">${stats.citiesCount}</span></p>
          </div>
        </div>
        
        <div class="mt-3">
          <p class="font-medium">Types de relations:</p>
          <ul class="text-sm mt-1">
            ${Object.entries(stats.relationTypes).map(([type, count]) => `
              <li><span>${this.formatAttributeName(type)}:</span> <span>${count}</span></li>
            `).join('')}
          </ul>
        </div>
      </div>
    `
  }
  
  showStatsModal() {
    const stats = this.calculateGraphStats()
    
    const modal = document.createElement('div')
    modal.classList.add('fixed', 'inset-0', 'z-50', 'flex', 'items-center', 'justify-center', 'bg-black', 'bg-opacity-50')
    
    modal.innerHTML = `
      <div class="bg-white rounded-lg shadow-lg p-6 max-w-md w-full mx-4">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-bold">Statistiques du graphe</h3>
          <button class="modal-close p-1 rounded-full hover:bg-gray-200">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/>
            </svg>
          </button>
        </div>
        
        <div class="mb-4">
          <div class="grid grid-cols-2 gap-4">
            <div>
              <p class="font-medium">Nœuds: <span class="font-normal">${stats.nodes}</span></p>
              <p class="font-medium">Arêtes: <span class="font-normal">${stats.edges}</span></p>
              <p class="font-medium">Densité: <span class="font-normal">${stats.density.toFixed(4)}</span></p>
              <p class="font-medium">Composants: <span class="font-normal">${stats.components}</span></p>
            </div>
            
            <div>
              <p class="font-medium">Degré max: <span class="font-normal">${stats.maxDegree}</span></p>
              <p class="font-medium">Degré moyen: <span class="font-normal">${stats.avgDegree.toFixed(2)}</span></p>
              <p class="font-medium">Familles: <span class="font-normal">${stats.familyCount}</span></p>
              <p class="font-medium">Villes: <span class="font-normal">${stats.citiesCount}</span></p>
            </div>
          </div>
          
          <div class="mt-3">
            <p class="font-medium">Types de relations:</p>
            <ul class="text-sm mt-1">
              ${Object.entries(stats.relationTypes).map(([type, count]) => `
                <li><span>${this.formatAttributeName(type)}:</span> <span>${count}</span></li>
              `).join('')}
            </ul>
          </div>
        </div>
        
        <div class="flex justify-end mt-4">
          <button class="modal-close px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200">
            Fermer
          </button>
        </div>
      </div>
    `
    
    document.body.appendChild(modal)
    
    // Ajouter l'écouteur d'événement pour fermer
    modal.querySelector('.modal-close').addEventListener('click', () => {
      document.body.removeChild(modal)
    })
    
    // Fermer la modale en cliquant à l'extérieur
    modal.addEventListener('click', (event) => {
      if (event.target === modal) {
        document.body.removeChild(modal)
      }
    })
  }
  
  calculateDensity() {
    const n = this.graph.order
    const m = this.graph.size
    return n <= 1 ? 0 : (2 * m) / (n * (n - 1))
  }
  
  calculateMaxDegree() {
    let maxDegree = 0
    this.graph.forEachNode((nodeId) => {
      const degree = this.graph.degree(nodeId)
      maxDegree = Math.max(maxDegree, degree)
    })
    return maxDegree
  }
  
  calculateAverageDegree() {
    const n = this.graph.order
    if (n === 0) return 0
    
    let totalDegree = 0
    this.graph.forEachNode((nodeId) => {
      totalDegree += this.graph.degree(nodeId)
    })
    
    return totalDegree / n
  }
  
  countCities() {
    let count = 0
    this.graph.forEachNode((nodeId) => {
      if (String(nodeId).startsWith('city_')) {
        count++
      }
    })
    return count
  }
  
  countRelationTypes() {
    const types = {}
    
    this.graph.forEachEdge((edgeId, attributes) => {
      const type = attributes.label || attributes.type || 'unknown'
      types[type] = (types[type] || 0) + 1
    })
    
    return types
  }
  
  showConnections(event) {
    // Obtenir l'ID du nœud à partir de l'événement ou du paramètre
    const nodeId = event && event.currentTarget 
      ? event.currentTarget.dataset.nodeId
      : event
    
    if (!this.graph.hasNode(nodeId)) {
      console.warn(`Node ${nodeId} not found in graph`)
      return
    }
    
    // Mettre en surbrillance ce nœud s'il n'est pas déjà sélectionné
    if (!this.selectedNodes.has(nodeId)) {
      this.selectedNodes.add(nodeId)
      this.graph.setNodeAttribute(nodeId, 'color', this.nodeStyles.selected.color)
    }
    
    // Mettre en surbrillance toutes les arêtes connectées et leurs nœuds
    this.graph.forEachEdge((edgeId, attributes) => {
      if (attributes.source === nodeId || attributes.target === nodeId) {
        // Mettre en surbrillance l'arête
        this.graph.setEdgeAttribute(edgeId, 'highlighted', true)
        this.graph.setEdgeAttribute(edgeId, 'color', '#FFD700') // Or
        
        // Mettre en surbrillance le nœud à l'autre extrémité
        const otherNodeId = attributes.source === nodeId ? attributes.target : attributes.source
        
        if (!this.selectedNodes.has(otherNodeId)) {
          this.graph.setNodeAttribute(otherNodeId, 'highlighted', true)
          this.graph.setNodeAttribute(otherNodeId, 'color', this.nodeStyles.highlight.color)
        }
      }
    })
    
    this.sigma.refresh()
  }
  
  calculateDynamicSizes() {
    const nodeCount = this.graph.order
    const edgeCount = this.graph.size
    
    // Calculer la taille des nœuds
    const baseNodeSize = 5
    const maxNodeSize = 15
    const nodeSizeFactor = Math.max(0.5, 1 - (nodeCount / 1000))
    const nodeSize = Math.max(baseNodeSize, maxNodeSize * nodeSizeFactor)
    
    // Calculer la taille des arêtes
    const baseEdgeSize = 0.5
    const maxEdgeSize = 2
    const edgeSizeFactor = Math.max(0.5, 1 - (edgeCount / 2000))
    const edgeSize = Math.max(baseEdgeSize, maxEdgeSize * edgeSizeFactor)
    
    return { nodeSize, edgeSize }
  }
  
  // Contrôles de navigation

  zoomIn() {
    if (!this.sigma) return
    
    const camera = this.sigma.getCamera()
    camera.animatedZoom({ duration: 600 })
  }

  zoomOut() {
    if (!this.sigma) return
    
    const camera = this.sigma.getCamera()
    camera.animatedUnzoom({ duration: 600 })
  }

  resetView() {
    if (!this.sigma) return
    
    const camera = this.sigma.getCamera()
    camera.animatedReset({ duration: 600 })
  }
  
  // Nettoyage
  
  disconnect() {
    // Arrêter les animations et libérer les ressources
    this.stopLayout()
    
    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
    }

    if (this.minimapResizeObserver) {
      this.minimapResizeObserver.disconnect()
    }
    
    if (this.sigma) {
      // Supprimer les écouteurs d'événements
      this.sigma.removeAllListeners()
      
      // Détruire l'instance sigma
      this.sigma.kill()
      this.sigma = null
    }
    
    // Nettoyer le graphe
    if (this.graph) {
      this.graph.clear()
      this.graph = null
    }
    
    console.log("Graph controller disconnected")
  }

  // Méthodes pour l'exportation du graphe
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
    context.fillRect(10, height - 40, 200, 30)
    context.fillStyle = 'rgba(0, 0, 0, 0.8)'
    context.font = '12px Arial'
    context.fillText(`GenealogyApp - Exporté le ${new Date().toLocaleString()}`, 15, height - 20)

    // Télécharger l'image
    const dataURL = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.href = dataURL
    link.download = `genealogy_graph_${Date.now()}.png`
    link.click()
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
      if (attributes.hidden) return
      
      const sourceData = this.sigma.getNodeDisplayData(attributes.source)
      const targetData = this.sigma.getNodeDisplayData(attributes.target)
      
      if (!sourceData || !targetData) return
      
      const line = document.createElementNS(svgNamespace, "line")
      line.setAttribute("x1", sourceData.x)
      line.setAttribute("y1", sourceData.y)
      line.setAttribute("x2", targetData.x)
      line.setAttribute("y2", targetData.y)
      line.setAttribute("stroke", attributes.color || "#999")
      line.setAttribute("stroke-width", attributes.size || 1)
      
      svg.appendChild(line)
    })
    
    // Ajouter les nœuds
    this.graph.forEachNode((nodeId, attributes) => {
      if (attributes.hidden) return
      
      const displayData = this.sigma.getNodeDisplayData(nodeId)
      if (!displayData) return
      
      const circle = document.createElementNS(svgNamespace, "circle")
      circle.setAttribute("cx", displayData.x)
      circle.setAttribute("cy", displayData.y)
      circle.setAttribute("r", displayData.size)
      circle.setAttribute("fill", attributes.color)
      
      svg.appendChild(circle)
      
      // Ajouter les étiquettes
      if (displayData.label) {
        const text = document.createElementNS(svgNamespace, "text")
        text.setAttribute("x", displayData.x + displayData.size + 2)
        text.setAttribute("y", displayData.y + 4)
        text.setAttribute("font-family", "Arial")
        text.setAttribute("font-size", "10px")
        text.setAttribute("fill", "#333")
        text.textContent = displayData.label
        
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
    metadata.textContent = `GenealogyApp - Exporté le ${new Date().toLocaleString()}`
    svg.appendChild(metadata)
    
    // Convertir en chaîne et télécharger
    const serializer = new XMLSerializer()
    const svgString = serializer.serializeToString(svg)
    const svgBlob = new Blob([svgString], { type: "image/svg+xml" })
    const url = URL.createObjectURL(svgBlob)
    
    const link = document.createElement("a")
    link.href = url
    link.download = `genealogy_graph_${Date.now()}.svg`
    link.click()
    
    URL.revokeObjectURL(url)
  }

  exportData() {
    if (!this.graph) return
    
    // Exporter les données du graphe en JSON
    const data = {
      nodes: [],
      edges: [],
      metadata: {
        exportDate: new Date().toISOString(),
        nodeCount: this.graph.order,
        edgeCount: this.graph.size
      }
    }
    
    // Ajouter les données des nœuds
    this.graph.forEachNode((nodeId, attributes) => {
      data.nodes.push({
        id: nodeId,
        ...attributes
      })
    })
    
    // Ajouter les données des arêtes
    this.graph.forEachEdge((edgeId, attributes) => {
      data.edges.push({
        id: edgeId,
        ...attributes
      })
    })
    
    // Convertir en JSON et télécharger
    const jsonString = JSON.stringify(data, null, 2)
    const jsonBlob = new Blob([jsonString], { type: "application/json" })
    const url = URL.createObjectURL(jsonBlob)
    
    const link = document.createElement("a")
    link.href = url
    link.download = `genealogy_graph_data_${Date.now()}.json`
    link.click()
    
    URL.revokeObjectURL(url)
  }

  // Méthodes pour le tri et l'organisation des nœuds
  sortByImportance() {
    if (!this.graph) return
    
    // Réinitialiser d'abord les positions actuelles
    this.stopLayout()
    
    const nodeImportances = new Map()
    
    // Calculer l'importance de chaque nœud (en fonction du nombre de connexions)
    this.graph.forEachNode((nodeId) => {
      const degree = this.graph.degree(nodeId)
      nodeImportances.set(nodeId, degree)
    })
    
    // Trier les nœuds par importance
    const sortedNodes = Array.from(nodeImportances.entries())
      .sort((a, b) => b[1] - a[1])
    
    // Positionner les nœuds en cercles concentriques selon leur importance
    const centerX = 0
    const centerY = 0
    const radiusStep = 5
    
    sortedNodes.forEach(([nodeId, importance], index) => {
      const ring = Math.floor(index / 10)
      const angleStep = (2 * Math.PI) / Math.min(10, sortedNodes.length - ring * 10)
      const angle = (index % 10) * angleStep
      
      const radius = (ring + 1) * radiusStep
      const x = centerX + radius * Math.cos(angle)
      const y = centerY + radius * Math.sin(angle)
      
      this.graph.setNodeAttribute(nodeId, 'x', x)
      this.graph.setNodeAttribute(nodeId, 'y', y)
    })
    
    this.sigma.refresh()
  }

  sortByConnections() {
    if (!this.graph) return
    
    // Réinitialiser d'abord les positions actuelles
    this.stopLayout()
    
    // Identifier les nœuds les plus connectés
    const hubNodes = []
    this.graph.forEachNode((nodeId) => {
      const degree = this.graph.degree(nodeId)
      hubNodes.push({ id: nodeId, degree })
    })
    
    // Trier les hubs par degré (nombre de connexions)
    hubNodes.sort((a, b) => b.degree - a.degree)
    
    // Positionner les hubs en cercle
    const centerX = 0
    const centerY = 0
    const hubRadius = 15
    
    const topHubs = hubNodes.slice(0, Math.min(8, hubNodes.length))
    const hubAngleStep = (2 * Math.PI) / topHubs.length
    
    // Placer les hubs principaux en cercle
    topHubs.forEach((hub, index) => {
      const angle = index * hubAngleStep
      const x = centerX + hubRadius * Math.cos(angle)
      const y = centerY + hubRadius * Math.sin(angle)
      
      this.graph.setNodeAttribute(hub.id, 'x', x)
      this.graph.setNodeAttribute(hub.id, 'y', y)
    })
    
    // Placer les nœuds restants en orbite autour de leur hub le plus connecté
    const nonHubNodes = hubNodes.slice(topHubs.length)
    
    nonHubNodes.forEach(node => {
      // Trouver le hub auquel ce nœud est connecté
      let connectedHub = null
      let maxHubDegree = -1
      
      for (const hub of topHubs) {
        if (this.graph.hasEdge(node.id, hub.id) || this.graph.hasEdge(hub.id, node.id)) {
          if (hub.degree > maxHubDegree) {
            connectedHub = hub
            maxHubDegree = hub.degree
          }
        }
      }
      
      if (connectedHub) {
        // Positionner en orbite autour du hub
        const hubX = this.graph.getNodeAttribute(connectedHub.id, 'x')
        const hubY = this.graph.getNodeAttribute(connectedHub.id, 'y')
        
        const angle = Math.random() * 2 * Math.PI
        const radius = 3 + Math.random() * 2
        
        const x = hubX + radius * Math.cos(angle)
        const y = hubY + radius * Math.sin(angle)
        
        this.graph.setNodeAttribute(node.id, 'x', x)
        this.graph.setNodeAttribute(node.id, 'y', y)
      } else {
        // Positionner aléatoirement
        const angle = Math.random() * 2 * Math.PI
        const radius = hubRadius + 5 + Math.random() * 10
        
        const x = centerX + radius * Math.cos(angle)
        const y = centerY + radius * Math.sin(angle)
        
        this.graph.setNodeAttribute(node.id, 'x', x)
        this.graph.setNodeAttribute(node.id, 'y', y)
      }
    })
    
    this.sigma.refresh()
  }

  sortByFamilies() {
    if (!this.graph) return
    
    // Réinitialiser d'abord les positions actuelles
    this.stopLayout()
    
    // Identifier les clusters familiaux
    const families = this.identifyFamilyClusters()
    
    // Positionner chaque famille séparément
    const layoutRadius = 25
    const familyAngleStep = (2 * Math.PI) / families.length
    
    families.forEach((family, familyIndex) => {
      const familyAngle = familyIndex * familyAngleStep
      const familyCenterX = layoutRadius * Math.cos(familyAngle)
      const familyCenterY = layoutRadius * Math.sin(familyAngle)
      
      // Positionner les membres de la famille en cercle autour du centre familial
      const memberCount = family.members.length
      const memberAngleStep = (2 * Math.PI) / memberCount
      const familyRadius = 2 + Math.sqrt(memberCount)
      
      family.members.forEach((memberId, memberIndex) => {
        const isCentralMember = (memberId === family.central_member)
        
        if (isCentralMember) {
          // Placer le membre central au centre
          this.graph.setNodeAttribute(memberId, 'x', familyCenterX)
          this.graph.setNodeAttribute(memberId, 'y', familyCenterY)
        } else {
          // Placer les autres membres en cercle
          const memberAngle = memberIndex * memberAngleStep
          const x = familyCenterX + familyRadius * Math.cos(memberAngle)
          const y = familyCenterY + familyRadius * Math.sin(memberAngle)
          
          this.graph.setNodeAttribute(memberId, 'x', x)
          this.graph.setNodeAttribute(memberId, 'y', y)
        }
      })
    })
    
    this.sigma.refresh()
  }

  sortByCities() {
    if (!this.graph) return
    
    // Réinitialiser d'abord les positions actuelles
    this.stopLayout()
    
    // Identifier les nœuds de type ville
    const cityNodes = []
    const personNodes = []
    
    this.graph.forEachNode((nodeId, attributes) => {
      if (String(nodeId).startsWith('city_')) {
        cityNodes.push(nodeId)
      } else {
        personNodes.push(nodeId)
      }
    })
    
    // Positionner les villes en cercle
    const centerX = 0
    const centerY = 0
    const cityRadius = 15
    const cityAngleStep = (2 * Math.PI) / cityNodes.length
    
    cityNodes.forEach((cityId, index) => {
      const angle = index * cityAngleStep
      const x = centerX + cityRadius * Math.cos(angle)
      const y = centerY + cityRadius * Math.sin(angle)
      
      this.graph.setNodeAttribute(cityId, 'x', x)
      this.graph.setNodeAttribute(cityId, 'y', y)
    })
    
    // Regrouper les personnes par ville
    const cityToPeople = {}
    
    cityNodes.forEach(cityId => {
      cityToPeople[cityId] = []
    })
    
    // Pour chaque personne, trouver sa ville
    personNodes.forEach(personId => {
      let personCity = null
      
      // Chercher une arête directe vers une ville
      this.graph.forEachEdge((edgeId, attributes) => {
        if ((attributes.source === personId && cityNodes.includes(attributes.target)) ||
            (attributes.target === personId && cityNodes.includes(attributes.source))) {
          personCity = attributes.source === personId ? attributes.target : attributes.source
        }
      })
      
      if (personCity) {
        cityToPeople[personCity] = cityToPeople[personCity] || []
        cityToPeople[personCity].push(personId)
      } else {
        // Si pas de ville associée, assigner à une ville aléatoire ou créer une catégorie "sans ville"
        const randomCityIndex = Math.floor(Math.random() * cityNodes.length)
        const randomCity = cityNodes[randomCityIndex]
        
        cityToPeople[randomCity] = cityToPeople[randomCity] || []
        cityToPeople[randomCity].push(personId)
      }
    })
    
    // Positionner les personnes autour de leur ville
    Object.entries(cityToPeople).forEach(([cityId, peopleIds]) => {
      const cityX = this.graph.getNodeAttribute(cityId, 'x')
      const cityY = this.graph.getNodeAttribute(cityId, 'y')
      
      const peopleCount = peopleIds.length
      const peopleAngleStep = (2 * Math.PI) / peopleCount
      const peopleRadius = 3 + Math.sqrt(peopleCount)
      
      peopleIds.forEach((personId, index) => {
        const angle = index * peopleAngleStep
        const jitter = (Math.random() - 0.5) * 0.5
        const radiusWithJitter = peopleRadius * (1 + jitter)
        
        const x = cityX + radiusWithJitter * Math.cos(angle)
        const y = cityY + radiusWithJitter * Math.sin(angle)
        
        this.graph.setNodeAttribute(personId, 'x', x)
        this.graph.setNodeAttribute(personId, 'y', y)
      })
    })
    
    this.sigma.refresh()
  }

  // Méthode pour mettre à jour les informations de sélection
  updateSelectionInfo() {
    if (!this.hasSelectionInfoTarget) return
    
    if (this.selectedNodes.size === 0) {
      this.selectionInfoTarget.innerHTML = `
        <p>Aucun nœud sélectionné</p>
      `
      return
    }
    
    // Compter les types de nœuds sélectionnés
    let peopleCount = 0
    let citiesCount = 0
    
    this.selectedNodes.forEach(nodeId => {
      if (String(nodeId).startsWith('city_')) {
        citiesCount++
      } else {
        peopleCount++
      }
    })
    
    // Afficher les informations de base
    this.selectionInfoTarget.innerHTML = `
      <p class="font-medium">${this.selectedNodes.size} nœud(s) sélectionné(s)</p>
      <div class="flex justify-between text-xs mt-1">
        <span>${peopleCount} personne(s)</span>
        <span>${citiesCount} ville(s)</span>
      </div>
    `
    
    // Si plusieurs nœuds sont sélectionnés, ajouter des informations sur les connexions
    if (this.selectedNodes.size > 1) {
      let directConnectionsCount = 0
      let indirectConnectionsCount = 0
      
      // Compter les connexions directes
      this.graph.forEachEdge((edgeId, attributes) => {
        if (this.selectedNodes.has(attributes.source) && this.selectedNodes.has(attributes.target)) {
          directConnectionsCount++
        }
      })
      
      // Ajouter les informations sur les connexions
      this.selectionInfoTarget.innerHTML += `
        <div class="text-xs mt-2">
          <div class="flex justify-between">
            <span>Connexions directes:</span>
            <span>${directConnectionsCount}</span>
          </div>
        </div>
      `
    }
  }

  // Méthode pour effacer la sélection
  clearSelection() {
    this.selectedNodes.forEach(nodeId => {
      const attributes = this.graph.getNodeAttributes(nodeId)
      this.graph.setNodeAttribute(nodeId, 'color', this.getDefaultColorForNode(attributes))
      this.graph.setNodeAttribute(nodeId, 'highlighted', false)
    })
    
    this.selectedNodes.clear()
    this.sigma.refresh()
    
    // Mettre à jour les informations de sélection
    this.updateSelectionInfo()
  }

  // Méthode pour identifier les clusters familiaux (inspirée du service Ruby)
  identifyFamilyClusters() {
    if (!this.graph) return []
    
    // Utiliser l'algorithme Union-Find
    const parentMap = {}
    
    // Initialiser chaque nœud comme son propre parent
    this.graph.forEachNode(nodeId => {
      // Ignorer les nœuds de ville
      if (!String(nodeId).startsWith('city_')) {
        parentMap[nodeId] = nodeId
      }
    })
    
    // Fonction pour trouver le parent racine
    const findRoot = (id) => {
      if (parentMap[id] !== id) {
        parentMap[id] = findRoot(parentMap[id])
      }
      return parentMap[id]
    }
    
    // Fonction pour unir deux clusters
    const union = (id1, id2) => {
      const root1 = findRoot(id1)
      const root2 = findRoot(id2)
      if (root1 !== root2) {
        parentMap[root2] = root1
      }
    }
    
    // Unir les nœuds connectés (seulement si ce ne sont pas des villes)
    this.graph.forEachEdge((edgeId, attributes) => {
      const source = attributes.source
      const target = attributes.target
      
      // Vérifier que ce ne sont pas des villes
      if (!String(source).startsWith('city_') && !String(target).startsWith('city_')) {
        union(source, target)
      }
    })
    
    // Regrouper par racine commune
    const clusterMap = {}
    Object.keys(parentMap).forEach(nodeId => {
      const root = findRoot(nodeId)
      clusterMap[root] = clusterMap[root] || []
      clusterMap[root].push(nodeId)
    })
    
    // Construire les clusters finaux
    const clusters = []
    Object.values(clusterMap).forEach(members => {
      clusters.push({
        size: members.length,
        members: members,
        central_member: this.findCentralMember(members)
      })
    })
    
    // Trier par taille (du plus grand au plus petit)
    clusters.sort((a, b) => b.size - a.size)
    
    return clusters
  }

  // Méthode pour trouver le membre central d'un cluster
  findCentralMember(members) {
    let maxDegree = -1
    let centralMember = null
    
    members.forEach(memberId => {
      const degree = this.graph.degree(memberId)
      if (degree > maxDegree) {
        maxDegree = degree
        centralMember = memberId
      }
    })
    
    return centralMember
  }

  // Remplacer/améliorer la méthode handleNodeClick existante
  handleNodeClick(event) {
    const nodeId = event.node
    const attributes = this.graph.getNodeAttributes(nodeId)
    
    // Basculer la sélection
    if (this.selectedNodes.has(nodeId)) {
      this.selectedNodes.delete(nodeId)
      this.graph.setNodeAttribute(nodeId, 'color', this.getDefaultColorForNode(attributes))
      this.graph.setNodeAttribute(nodeId, 'highlighted', false)
    } else {
      this.selectedNodes.add(nodeId)
      this.graph.setNodeAttribute(nodeId, 'color', this.nodeStyles.selected.color)
      this.graph.setNodeAttribute(nodeId, 'highlighted', true)
    }
    
    this.sigma.refresh()
    
    // Mettre à jour les informations de sélection
    this.updateSelectionInfo()
    
    // Afficher les détails du nœud
    if (this.hasNodeDetailsTarget) {
      this.nodeDetailsTarget.innerHTML = this.formatNodeDetails(attributes)
      this.nodeDetailsTarget.classList.remove('hidden')
    } else {
      this.showNodeModal(attributes)
    }
    
    // Si plusieurs nœuds sont sélectionnés, afficher les connexions entre eux
    if (this.selectedNodes.size > 1) {
      this.highlightConnectionsBetweenSelected()
    }
  }

  // Améliorations pour la méthode formatNodeDetails
  formatNodeDetails(attributes) {
    // Déterminer le type de nœud
    const isCity = String(attributes.id).startsWith('city_')
    
    // Contenu pour l'en-tête
    let headerContent = ""
    
    if (isCity) {
      headerContent = `
        <div class="flex items-center px-4 py-3 bg-red-50 border-b border-red-100">
          <div class="flex-shrink-0 mr-3">
            <div class="p-2 bg-red-100 rounded-full">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
          </div>
          <div>
            <h3 class="text-lg font-semibold text-gray-900">Ville: ${attributes.label || "Sans nom"}</h3>
            <p class="text-sm text-gray-600">${attributes.country || "Pays non spécifié"}</p>
          </div>
          <button class="ml-auto text-gray-400 hover:text-gray-500" data-action="click->graph#closeNodeDetails">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd" />
            </svg>
          </button>
        </div>
      `
    } else {
      // Pour une personne
      // Extraire les détails de la personne
      const firstName = attributes.first_name || ""
      const lastName = attributes.last_name || ""
      const fullName = attributes.label || `${firstName} ${lastName}`.trim()
      const birthDate = attributes.birth_date ? new Date(attributes.birth_date).toLocaleDateString() : "Inconnue"
      const deathDate = attributes.death_date ? new Date(attributes.death_date).toLocaleDateString() : ""
      const age = this.calculateAge(attributes.birth_date, attributes.death_date, attributes.alive)
      
      headerContent = `
        <div class="flex items-center px-4 py-3 bg-blue-50 border-b border-blue-100">
          <div class="flex-shrink-0 mr-3">
            <div class="p-2 bg-blue-100 rounded-full">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
          </div>
          <div>
            <h3 class="text-lg font-semibold text-gray-900">${fullName}</h3>
            <p class="text-sm text-gray-600">
              <span>${birthDate}</span>
              ${deathDate ? `- <span>${deathDate}</span>` : ""}
              ${age ? `(${age} ans)` : ""}
            </p>
          </div>
          <button class="ml-auto text-gray-400 hover:text-gray-500" data-action="click->graph#closeNodeDetails">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd" />
            </svg>
          </button>
        </div>
      `
    }
    
    // Filtrer les attributs techniques
    const technicalAttrs = ['x', 'y', 'size', 'color', 'highlighted', 'hidden', 'type', 'image', 'label', 'id']
    const displayAttrs = Object.entries(attributes)
      .filter(([key]) => !technicalAttrs.includes(key))
    
    // Générer le contenu des attributs
    let attributesContent = ""
    if (displayAttrs.length > 0) {
      attributesContent = `
        <div class="px-4 py-3">
          <h4 class="text-sm font-medium text-gray-700 mb-2">Détails</h4>
          <ul class="space-y-1">
            ${displayAttrs.map(([key, value]) => {
              // Formater la valeur selon son type
              let formattedValue = value
              if (value === true) formattedValue = "Oui"
              else if (value === false) formattedValue = "Non"
              else if (value === null || value === undefined) formattedValue = "-"
              else if (key.includes('date') && value) {
                try {
                  formattedValue = new Date(value).toLocaleDateString()
                } catch (e) {
                  // Si la conversion échoue, garder la valeur telle quelle
                }
              }
              
              return `
                <li class="text-sm">
                  <span class="font-medium text-gray-600">${this.formatAttributeName(key)}:</span>
                  <span class="text-gray-800">${formattedValue}</span>
                </li>
              `
            }).join('')}
          </ul>
        </div>
      `
    } else {
      attributesContent = `
        <div class="px-4 py-3">
          <p class="text-sm text-gray-500">Aucune information supplémentaire disponible</p>
        </div>
      `
    }
    
    // Ajouter des boutons d'action
    const actionButtons = `
      <div class="px-4 py-3 bg-gray-50 border-t border-gray-200">
        <div class="flex flex-wrap gap-2">
          <button data-action="click->graph#centerOnNode" data-node-id="${attributes.id}"
                  class="px-2 py-1 text-xs bg-blue-50 text-blue-700 rounded hover:bg-blue-100 border border-blue-200"
                  aria-label="Centrer sur ce nœud">
            <span class="flex items-center">
              <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              Centrer
            </span>
          </button>
          
          ${isCity ? '' : `
            <button data-action="click->graph#showConnections" data-node-id="${attributes.id}"
                    class="px-2 py-1 text-xs bg-green-50 text-green-700 rounded hover:bg-green-100 border border-green-200">
              <span class="flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                Relations
              </span>
            </button>
          `}
          
          <button data-action="click->graph#closeNodeDetails"
                  class="px-2 py-1 text-xs bg-gray-50 text-gray-700 rounded hover:bg-gray-100 border border-gray-300">
            <span class="flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
              Fermer
            </span>
          </button>
        </div>
      </div>
    `
    
    // Combiner tous les éléments
    return `
      <div class="h-full flex flex-col overflow-hidden rounded-lg border border-gray-200">
        ${headerContent}
        <div class="flex-1 overflow-y-auto">
          ${attributesContent}
        </div>
        ${actionButtons}
      </div>
    `
  }

  // Méthode pour fermer le panneau de détails
  closeNodeDetails() {
    if (this.hasNodeDetailsTarget) {
      this.nodeDetailsTarget.classList.add('hidden')
    }
  }

  // Méthode pour calculer l'âge
  calculateAge(birthDate, deathDate, isAlive) {
    if (!birthDate) return null
    
    try {
      const birth = new Date(birthDate)
      const end = deathDate ? new Date(deathDate) : isAlive !== false ? new Date() : null
      
      if (!end) return null
      
      let age = end.getFullYear() - birth.getFullYear()
      const monthDiff = end.getMonth() - birth.getMonth()
      
      if (monthDiff < 0 || (monthDiff === 0 && end.getDate() < birth.getDate())) {
        age--
      }
      
      return age >= 0 ? age : null
    } catch (e) {
      return null
    }
  }

  // Améliorations pour afficher les statistiques
  calculateGraphStats() {
    if (!this.graph) return {}
    
    // Collecter les statistiques de base
    const totalNodes = this.graph.order
    const totalEdges = this.graph.size
    
    // Compter les différents types de nœuds
    let personCount = 0
    let cityCount = 0
    
    this.graph.forEachNode((nodeId) => {
      if (String(nodeId).startsWith('city_')) {
        cityCount++
      } else {
        personCount++
      }
    })
    
    // Compter les différents types de relations
    const relationTypes = {}
    this.graph.forEachEdge((edgeId, attributes) => {
      const relationType = attributes.label || attributes.type || 'unknown'
      relationTypes[relationType] = (relationTypes[relationType] || 0) + 1
    })
    
    // Calculer la densité du graphe (nombre d'arêtes / nombre possible d'arêtes)
    let density = 0
    if (totalNodes > 1) {
      density = (2 * totalEdges) / (totalNodes * (totalNodes - 1))
    }
    
    // Trouver le nœud avec le plus de connexions
    let maxConnections = 0
    let mostConnectedNode = null
    
    this.graph.forEachNode((nodeId) => {
      const degree = this.graph.degree(nodeId)
      if (degree > maxConnections) {
        maxConnections = degree
        mostConnectedNode = nodeId
      }
    })
    
    // Calculer le degré moyen
    const avgDegree = totalNodes > 0 ? (2 * totalEdges) / totalNodes : 0
    
    // Identifier les clusters familiaux
    const familyClusters = this.identifyFamilyClusters()
    
    return {
      totalNodes,
      totalEdges,
      personCount,
      cityCount,
      density,
      avgDegree,
      maxConnections,
      mostConnectedNode: this.graph.getNodeAttributes(mostConnectedNode || '')?.label || 'N/A',
      relationTypes,
      familyClusters: familyClusters.length,
      largestClusterSize: familyClusters.length > 0 ? familyClusters[0].size : 0
    }
  }

  // Améliorations pour la méthode toggleStats
  toggleStats() {
    if (!this.hasStatsPanelTarget) return
    
    const isHidden = this.statsPanelTarget.classList.contains('hidden')
    
    if (isHidden) {
      // Calculer et afficher les statistiques
      const stats = this.calculateGraphStats()
      
      // Mettre à jour le panneau avec les statistiques
      this.statsPanelTarget.innerHTML = `
        <h3 class="font-medium text-gray-900 mb-3 flex items-center">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1.5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          Statistiques du graphe
        </h3>
        
        <div class="space-y-4">
          <!-- Statistiques générales -->
          <div>
            <h4 class="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Général</h4>
            <ul class="space-y-1 text-sm">
              <li class="flex justify-between">
                <span class="text-gray-600">Nœuds totaux:</span>
                <span class="font-medium text-gray-900">${stats.totalNodes}</span>
              </li>
              <li class="flex justify-between">
                <span class="text-gray-600">Personnes:</span>
                <span class="font-medium text-gray-900">${stats.personCount}</span>
              </li>
              <li class="flex justify-between">
                <span class="text-gray-600">Villes:</span>
                <span class="font-medium text-gray-900">${stats.cityCount}</span>
              </li>
              <li class="flex justify-between">
                <span class="text-gray-600">Relations:</span>
                <span class="font-medium text-gray-900">${stats.totalEdges}</span>
              </li>
            </ul>
          </div>
          
          <!-- Mesures de graphe -->
          <div>
            <h4 class="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Mesures</h4>
            <ul class="space-y-1 text-sm">
              <li class="flex justify-between">
                <span class="text-gray-600">Densité:</span>
                <span class="font-medium text-gray-900">${stats.density.toFixed(4)}</span>
              </li>
              <li class="flex justify-between">
                <span class="text-gray-600">Degré moyen:</span>
                <span class="font-medium text-gray-900">${stats.avgDegree.toFixed(2)}</span>
              </li>
              <li class="flex justify-between">
                <span class="text-gray-600">Connexions max:</span>
                <span class="font-medium text-gray-900">${stats.maxConnections}</span>
              </li>
              <li class="flex justify-between">
                <span class="text-gray-600">Nœud le plus connecté:</span>
                <span class="font-medium text-gray-900">${stats.mostConnectedNode}</span>
              </li>
            </ul>
          </div>
          
          <!-- Statistiques des clusters -->
          <div>
            <h4 class="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Clusters</h4>
            <ul class="space-y-1 text-sm">
              <li class="flex justify-between">
                <span class="text-gray-600">Familles détectées:</span>
                <span class="font-medium text-gray-900">${stats.familyClusters}</span>
              </li>
              <li class="flex justify-between">
                <span class="text-gray-600">Taille max. famille:</span>
                <span class="font-medium text-gray-900">${stats.largestClusterSize}</span>
              </li>
            </ul>
          </div>
          
          <!-- Types de relations -->
          <div>
            <h4 class="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Types de relations</h4>
            <ul class="space-y-1 text-sm">
              ${Object.entries(stats.relationTypes).map(([type, count]) => `
                <li class="flex justify-between">
                  <span class="text-gray-600">${this.formatAttributeName(type)}:</span>
                  <span class="font-medium text-gray-900">${count}</span>
                </li>
              `).join('')}
            </ul>
          </div>
        </div>
      `
      
      this.statsPanelTarget.classList.remove('hidden')
      
      // Mettre à jour le texte du bouton
      if (this.hasStatsButtonTarget) {
        this.statsButtonTarget.textContent = "Masquer stats"
      }
    } else {
      this.statsPanelTarget.classList.add('hidden')
      
      // Mettre à jour le texte du bouton
      if (this.hasStatsButtonTarget) {
        this.statsButtonTarget.textContent = "Statistiques"
      }
    }
  }


};
