// Contrôleur Stimulus pour le graphique en camembert des origines
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["canvas", "legend"]
  
  connect() {
    // Récupérer les données depuis les attributs data
    const originsData = this.getOriginsData()
    
    if (originsData && Object.keys(originsData).length > 0) {
      this.renderChart(originsData)
    }
  }
  
  getOriginsData() {
    // Essayer de récupérer les données depuis différentes sources
    const scriptTag = document.querySelector('script[type="application/json"][data-origins]')
    if (scriptTag) {
      return JSON.parse(scriptTag.textContent)
    }
    
    // Fallback: récupérer depuis une variable globale si elle existe
    if (window.originsData) {
      return window.originsData
    }
    
    return null
  }
  
  renderChart(data) {
    // Créer le canvas s'il n'existe pas
    let canvas = this.hasCanvasTarget ? this.canvasTarget : this.createCanvas()
    
    const ctx = canvas.getContext('2d')
    const centerX = canvas.width / 2
    const centerY = canvas.height / 2
    const radius = Math.min(centerX, centerY) - 30
    
    // Couleurs pour les pays
    const colors = [
      '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
      '#06B6D4', '#84CC16', '#F97316', '#EC4899', '#6B7280'
    ]
    
    // Calculer le total
    const total = Object.values(data).reduce((sum, stats) => sum + stats.count, 0)
    
    // Effacer le canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    
    let currentAngle = 0
    const segments = []
    
    // Dessiner les secteurs
    Object.entries(data).forEach(([country, stats], index) => {
      const sliceAngle = (stats.count / total) * 2 * Math.PI
      const color = colors[index % colors.length]
      
      // Dessiner le secteur
      ctx.beginPath()
      ctx.moveTo(centerX, centerY)
      ctx.arc(centerX, centerY, radius, currentAngle, currentAngle + sliceAngle)
      ctx.fillStyle = color
      ctx.fill()
      
      // Ajouter une bordure
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 2
      ctx.stroke()
      
      // Ajouter le texte si le secteur est assez grand
      if (sliceAngle > 0.15) {
        const textAngle = currentAngle + sliceAngle / 2
        const textX = centerX + Math.cos(textAngle) * (radius * 0.7)
        const textY = centerY + Math.sin(textAngle) * (radius * 0.7)
        
        ctx.fillStyle = 'white'
        ctx.font = 'bold 12px Arial'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(stats.count.toString(), textX, textY)
      }
      
      // Stocker les informations du segment pour l'interactivité
      segments.push({
        country,
        stats,
        color,
        startAngle: currentAngle,
        endAngle: currentAngle + sliceAngle
      })
      
      currentAngle += sliceAngle
    })
    
    // Ajouter l'interactivité
    this.addInteractivity(canvas, segments, centerX, centerY, radius)
    
    // Générer la légende
    this.generateLegend(segments)
  }
  
  createCanvas() {
    const canvas = document.createElement('canvas')
    canvas.width = this.element.offsetWidth
    canvas.height = this.element.offsetHeight
    canvas.className = 'w-full h-full'
    this.element.appendChild(canvas)
    return canvas
  }
  
  addInteractivity(canvas, segments, centerX, centerY, radius) {
    const tooltip = this.createTooltip()
    
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      
      // Calculer l'angle et la distance depuis le centre
      const dx = x - centerX
      const dy = y - centerY
      const distance = Math.sqrt(dx * dx + dy * dy)
      const angle = Math.atan2(dy, dx)
      
      // Normaliser l'angle pour qu'il soit entre 0 et 2π
      const normalizedAngle = angle < 0 ? angle + 2 * Math.PI : angle
      
      // Trouver le segment correspondant
      const hoveredSegment = segments.find(segment => 
        distance <= radius && 
        normalizedAngle >= segment.startAngle && 
        normalizedAngle <= segment.endAngle
      )
      
      if (hoveredSegment) {
        canvas.style.cursor = 'pointer'
        this.showTooltip(tooltip, hoveredSegment, e.clientX, e.clientY)
      } else {
        canvas.style.cursor = 'default'
        this.hideTooltip(tooltip)
      }
    })
    
    canvas.addEventListener('mouseleave', () => {
      this.hideTooltip(tooltip)
    })
  }
  
  createTooltip() {
    const tooltip = document.createElement('div')
    tooltip.className = 'absolute z-10 bg-gray-900 text-white px-3 py-2 rounded-lg shadow-lg text-sm pointer-events-none opacity-0 transition-opacity duration-200'
    document.body.appendChild(tooltip)
    return tooltip
  }
  
  showTooltip(tooltip, segment, x, y) {
    tooltip.innerHTML = `
      <div class="font-medium">${segment.country}</div>
      <div class="text-gray-300">
        ${segment.stats.count} personnes (${segment.stats.percentage}%)
      </div>
    `
    tooltip.style.left = `${x + 10}px`
    tooltip.style.top = `${y - 10}px`
    tooltip.classList.remove('opacity-0')
    tooltip.classList.add('opacity-100')
  }
  
  hideTooltip(tooltip) {
    tooltip.classList.remove('opacity-100')
    tooltip.classList.add('opacity-0')
  }
  
  generateLegend(segments) {
    if (!this.hasLegendTarget) return
    
    const legendHTML = segments.map(segment => `
      <div class="flex items-center justify-between text-sm py-1">
        <div class="flex items-center">
          <div class="w-3 h-3 rounded-full mr-2" style="background-color: ${segment.color}"></div>
          <span class="font-medium">${segment.country}</span>
        </div>
        <span class="text-gray-600">${segment.stats.count} (${segment.stats.percentage}%)</span>
      </div>
    `).join('')
    
    this.legendTarget.innerHTML = legendHTML
  }
  
  disconnect() {
    // Nettoyer les tooltips
    const tooltips = document.querySelectorAll('.absolute.z-10.bg-gray-900')
    tooltips.forEach(tooltip => tooltip.remove())
  }
};
