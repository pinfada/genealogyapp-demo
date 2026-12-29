// app/javascript/controllers/professional_network_controller.js
import { Controller } from "@hotwired/stimulus"
import * as d3 from "d3"
import { chemin } from "chemin"

export default class extends Controller {
  static targets = ["networkGraph", "skillFilter", "companyFilter", "personCard", "skillStats"]
  
  connect() {
    if (this.hasNetworkGraphTarget) {
      this.initializeNetworkGraph()
    }
    
    if (this.hasSkillStatsTarget) {
      this.fetchSkillStats()
    }
  }
  
  initializeNetworkGraph() {
    const graphData = JSON.parse(this.networkGraphTarget.dataset.networkData)
    
    // Configuration du graphique D3.js
    const width = 800
    const height = 600
    
    const svg = d3.select(this.networkGraphTarget)
      .append("svg")
      .attr("width", width)
      .attr("height", height)
    
    // Création de la simulation de force
    const simulation = d3.forceSimulation(graphData.nodes)
      .force("link", d3.forceLink(graphData.links).id(d => d.id).distance(100))
      .force("charge", d3.forceManyBody().strength(-400))
      .force("center", d3.forceCenter(width / 2, height / 2))
    
    // Ajout des liens
    const link = svg.append("g")
      .selectAll("line")
      .data(graphData.links)
      .enter()
      .append("line")
      .attr("stroke-width", d => d.current ? 3 : 1)
      .attr("stroke", d => d.type === 'colleague' ? "#6366F1" : "#9CA3AF")
    
    // Ajout des nœuds
    const node = svg.append("g")
      .selectAll("circle")
      .data(graphData.nodes)
      .enter()
      .append("circle")
      .attr("r", d => d.type === 'person' ? 10 : 15)
      .attr("fill", d => d.type === 'person' ? "#3B82F6" : "#F59E0B")
      .call(d3.drag()
        .on("start", dragstarted)
        .on("drag", dragged)
        .on("end", dragended))
    
    // Ajout des étiquettes
    const label = svg.append("g")
      .selectAll("text")
      .data(graphData.nodes)
      .enter()
      .append("text")
      .text(d => d.name)
      .attr("font-size", 12)
      .attr("dx", 15)
      .attr("dy", 4)
    
    // Mise à jour de la position des éléments à chaque tick de la simulation
    simulation.on("tick", () => {
      link
        .attr("x1", d => d.source.x)
        .attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x)
        .attr("y2", d => d.target.y)
      
      node
        .attr("cx", d => d.x)
        .attr("cy", d => d.y)
      
      label
        .attr("x", d => d.x)
        .attr("y", d => d.y)
    })
    
    // Fonctions pour le drag & drop
    function dragstarted(event, d) {
      if (!event.active) simulation.alphaTarget(0.3).restart()
      d.fx = d.x
      d.fy = d.y
    }
    
    function dragged(event, d) {
      d.fx = event.x
      d.fy = event.y
    }
    
    function dragended(event, d) {
      if (!event.active) simulation.alphaTarget(0)
      d.fx = null
      d.fy = null
    }
    
    // Ajouter des événements de survol pour afficher des informations détaillées
    node.on("mouseover", (event, d) => {
      this.showPersonDetails(d)
    })
  }
  
  showPersonDetails(person) {
    if (!this.hasPersonCardTarget || person.type !== 'person') return
    
    const personId = person.id.split('_')[1]
    
    // Charger les détails de la personne via une requête AJAX
    fetch(chemin(`/projects/${this.data.get("projectId")}/people/${personId}/professional_profile`))
      .then(response => response.json())
      .then(data => {
        this.personCardTarget.innerHTML = this.renderPersonCard(data)
        this.personCardTarget.classList.remove("hidden")
      })
  }
  
  renderPersonCard(data) {
    return `
      <div class="bg-white p-4 rounded-lg shadow-lg">
        <h3 class="font-bold text-lg">${data.full_name}</h3>
        <p class="text-gray-600">${data.current_position || 'Aucun poste actuel'}</p>
        
        <h4 class="font-semibold mt-3">Compétences principales:</h4>
        <ul class="mt-1 space-y-1">
          ${data.top_skills.map(skill => 
            `<li class="flex items-center">
              <span class="text-blue-600">${skill.name}</span>
              <span class="ml-2 text-sm">(${this.proficiencyLabel(skill.proficiency_level)})</span>
            </li>`
          ).join('')}
        </ul>
        
        <h4 class="font-semibold mt-3">Expérience professionnelle:</h4>
        <ul class="mt-1 space-y-2">
          ${data.employments.map(emp => 
            `<li>
              <div class="font-medium">${emp.company_name}</div>
              <div class="text-sm text-gray-600">${emp.position || 'Non spécifié'}</div>
              <div class="text-xs text-gray-500">${emp.date_range}</div>
            </li>`
          ).join('')}
        </ul>
        
        <div class="mt-4 flex justify-end">
          <a href="/projects/${data.project_id}/people/${data.id}" 
             class="text-blue-600 hover:underline text-sm">Voir profil complet</a>
        </div>
      </div>
    `
  }
  
  proficiencyLabel(level) {
    const labels = {
      0: 'Débutant',
      1: 'Intermédiaire',
      2: 'Avancé',
      3: 'Expert',
      4: 'Maître',
      5: 'Guru'
    }
    return labels[level] || 'Inconnu'
  }
  
  filterBySkill(event) {
    const skillId = event.target.value
    
    if (skillId === '') {
      document.querySelectorAll('.person-card').forEach(card => {
        card.classList.remove('hidden')
      })
      return
    }
    
    document.querySelectorAll('.person-card').forEach(card => {
      if (card.dataset.skillIds.includes(skillId)) {
        card.classList.remove('hidden')
      } else {
        card.classList.add('hidden')
      }
    })
  }
  
  filterByCompany(event) {
    const companyId = event.target.value
    
    if (companyId === '') {
      document.querySelectorAll('.person-card').forEach(card => {
        card.classList.remove('hidden')
      })
      return
    }
    
    document.querySelectorAll('.person-card').forEach(card => {
      if (card.dataset.companyIds.includes(companyId)) {
        card.classList.remove('hidden')
      } else {
        card.classList.add('hidden')
      }
    })
  }
  
  fetchSkillStats() {
    fetch(chemin(`/projects/${this.data.get("projectId")}/professional_network/skill_stats`))
      .then(response => response.json())
      .then(data => {
        this.renderSkillStats(data)
      })
  }
  
  renderSkillStats(data) {
    // Création d'un graphique de compétences avec D3.js
    const width = 500
    const height = 300
    const margin = { top: 20, right: 30, bottom: 40, left: 40 }
    
    const svg = d3.select(this.skillStatsTarget)
      .append("svg")
      .attr("width", width)
      .attr("height", height)
    
    const x = d3.scaleBand()
      .domain(data.skills.map(d => d.name))
      .range([margin.left, width - margin.right])
      .padding(0.1)
    
    const y = d3.scaleLinear()
      .domain([0, d3.max(data.skills, d => d.count)])
      .nice()
      .range([height - margin.bottom, margin.top])
    
    // Barres du graphique
    svg.append("g")
      .selectAll("rect")
      .data(data.skills)
      .join("rect")
      .attr("x", d => x(d.name))
      .attr("y", d => y(d.count))
      .attr("height", d => y(0) - y(d.count))
      .attr("width", x.bandwidth())
      .attr("fill", "#3B82F6")
    
    // Axe X
    svg.append("g")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x))
      .selectAll("text")
      .attr("transform", "rotate(-45)")
      .style("text-anchor", "end")
    
    // Axe Y
    svg.append("g")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y))
    
    // Titre
    svg.append("text")
      .attr("x", width / 2)
      .attr("y", margin.top)
      .attr("text-anchor", "middle")
      .text("Compétences les plus répandues")
  }
};
