// app/javascript/controllers/notification_dropdown_controller.js
import { Controller } from "@hotwired/stimulus"
import { chemin } from "chemin"

export default class extends Controller {
  static targets = ["menu", "content"]

  connect() {
    // Fermer le dropdown quand on clique en dehors
    document.addEventListener("click", this.handleClickOutside.bind(this))
    
    // Optionnel : Rafraîchir périodiquement les notifications
    this.startRefreshTimer()
  }

  disconnect() {
    // Nettoyage des écouteurs d'événements
    document.removeEventListener("click", this.handleClickOutside.bind(this))
    
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
    }
  }

  toggle(event) {
    event.stopPropagation()
    this.menuTarget.classList.toggle("hidden")
  }

  hide() {
    this.menuTarget.classList.add("hidden")
  }

  handleClickOutside(event) {
    if (!this.element.contains(event.target) && !this.menuTarget.classList.contains("hidden")) {
      this.hide()
    }
  }

  markAllAsRead(event) {
    event.preventDefault()
    
    fetch(chemin("/api/notifications/mark_all_as_read"), {
      method: "PATCH",
      headers: {
        "X-CSRF-Token": document.querySelector("meta[name='csrf-token']").content,
        "Content-Type": "application/json"
      },
      credentials: "same-origin"
    })
    .then(response => {
      if (response.ok) {
        // Mettre à jour l'interface utilisateur
        const counter = document.querySelector(".notification-counter")
        if (counter) counter.remove()
        
        // Marquer visuellement toutes les notifications comme lues
        this.contentTarget.querySelectorAll("[data-notification-id]").forEach(notif => {
          notif.classList.add("opacity-60")
          const readButton = notif.querySelector("[data-action='notification-item#markAsRead']")
          if (readButton) readButton.remove()
        })
      }
    })
    .catch(error => {
      console.error("Erreur lors du marquage des notifications:", error)
    })
  }
  
  refreshNotifications() {
    fetch(chemin("/api/notifications/recent"), {
      headers: {
        "Accept": "text/html",
        "X-Requested-With": "XMLHttpRequest"
      },
      credentials: "same-origin"
    })
    .then(response => response.text())
    .then(html => {
      this.contentTarget.innerHTML = html
      
      // Mettre à jour le compteur
      this.updateCounter()
    })
    .catch(error => {
      console.error("Erreur lors du rafraîchissement des notifications:", error)
    })
  }
  
  updateCounter() {
    const unreadCount = this.contentTarget.querySelectorAll("[data-notification-id]:not(.opacity-60)").length
    let counter = document.querySelector(".notification-counter")
    
    if (unreadCount > 0) {
      if (!counter) {
        const button = this.element.querySelector("button")
        counter = document.createElement("span")
        counter.className = "absolute top-0 right-0 transform translate-x-1/2 -translate-y-1/2 bg-red-600 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center notification-counter"
        button.appendChild(counter)
      }
      
      counter.textContent = unreadCount > 99 ? "99+" : unreadCount
    } else if (counter) {
      counter.remove()
    }
  }
  
  startRefreshTimer() {
    // Rafraîchir toutes les 60 secondes
    this.refreshTimer = setInterval(() => {
      this.refreshNotifications()
    }, 60000)
  }
};
