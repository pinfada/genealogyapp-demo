// app/javascript/controllers/import_export_controller.js
// Contrôleur Stimulus pour améliorer l'UX des imports/exports avec feedback visuel

import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["fileInput", "uploadButton", "progressBar", "status", "exportButton"]
  static values = { 
    importUrl: String,
    exportUrl: String,
    asyncMode: Boolean 
  }

  connect() {
    console.log("Import/Export controller connected")
    this.setupFileInputHandler()
    this.setupCSPCompatibleDownloads()
    this.testCSPCompatibilityAndWarn()
  }

  // Configuration du gestionnaire de fichiers pour l'import
  setupFileInputHandler() {
    if (this.hasFileInputTarget) {
      this.fileInputTarget.addEventListener('change', (event) => {
        this.handleFileSelection(event)
      })
    }
  }

  // Configuration des téléchargements compatibles CSP
  setupCSPCompatibleDownloads() {
    // Vérifier que les blob URLs sont autorisées par CSP
    this.testCSPBlobSupport()
  }

  // Test de support des blob URLs (compatible CSP)
  testCSPBlobSupport() {
    try {
      const testBlob = new Blob(['test'], { type: 'text/plain' })
      const testUrl = URL.createObjectURL(testBlob)
      URL.revokeObjectURL(testUrl)
      console.log("✅ Blob URLs supportées - Export fonctionne")
    } catch (error) {
      console.warn("⚠️ Blob URLs bloquées par CSP:", error)
      this.showCSPWarning()
    }
  }

  // Gestion de la sélection de fichier pour import
  handleFileSelection(event) {
    const file = event.target.files[0]
    if (!file) return

    // Validation du fichier
    if (!this.validateImportFile(file)) return

    // Mise à jour de l'interface
    this.updateUploadButton(file)
    this.showFilePreview(file)
  }

  // Validation du fichier d'import
  validateImportFile(file) {
    // Vérifier le type MIME
    const allowedTypes = ['application/json', 'text/plain', 'application/x-gedcom', 'text/x-gedcom', '']
    const allowedExtension = /\.(json|ged|gedcom)$/i.test(file.name)
    if (!allowedTypes.includes(file.type) || !allowedExtension) {
      this.showError("Type de fichier non autorisé. Utilisez un fichier JSON ou GEDCOM.")
      return false
    }

    // Vérifier la taille (50MB max comme dans le service)
    const maxSize = 50 * 1024 * 1024 // 50MB
    if (file.size > maxSize) {
      this.showError(`Fichier trop volumineux (${this.formatFileSize(file.size)}). Maximum: 50MB`)
      return false
    }

    return true
  }

  // Mise à jour du bouton d'upload
  updateUploadButton(file) {
    if (this.hasUploadButtonTarget) {
      this.uploadButtonTarget.textContent = `Importer ${file.name}`
      this.uploadButtonTarget.disabled = false
      this.uploadButtonTarget.classList.remove('opacity-50')
    }
  }

  // Aperçu du fichier sélectionné
  showFilePreview(file) {
    const preview = {
      name: file.name,
      size: this.formatFileSize(file.size),
      type: file.type,
      lastModified: new Date(file.lastModified).toLocaleDateString()
    }

    this.updateStatus(`Fichier sélectionné: ${preview.name} (${preview.size})`, 'info')
  }

  // Déclenchement de l'import (mode synchrone ou asynchrone)
  async startImport(event) {
    event.preventDefault()
    
    const form = event.target.closest('form')
    const formData = new FormData(form)
    
    if (!formData.get('file')) {
      this.showError("Veuillez sélectionner un fichier")
      return
    }

    // Choisir le mode d'import selon la configuration
    const file = formData.get('file')
    const isJson = file && /\.json$/i.test(file.name)
    if (this.asyncModeValue && isJson) {
      await this.startAsyncImport(formData)
    } else {
      await this.startSyncImport(form)
    }
  }

  // Import synchrone (pour les petits fichiers)
  async startSyncImport(form) {
    this.showProgress("Import en cours...", 0)
    
    try {
      // Laisser Rails gérer l'import synchrone
      form.submit()
    } catch (error) {
      this.showError(`Erreur lors de l'import: ${error.message}`)
    }
  }

  // Import asynchrone (pour les gros fichiers)
  async startAsyncImport(formData) {
    this.showProgress("Lancement de l'import asynchrone...", 10)

    try {
      const response = await fetch(this.importUrlValue.replace('/import', '/import_async'), {
        method: 'POST',
        body: formData,
        headers: {
          'X-CSRF-Token': document.querySelector('[name="csrf-token"]').content
        }
      })

      const result = await response.json()

      if (response.ok) {
        this.startProgressTracking(result.job_id, result.progress_url)
      } else {
        this.showError(result.error || 'Erreur lors du lancement de l\'import')
      }
    } catch (error) {
      this.showError(`Erreur réseau: ${error.message}`)
    }
  }

  // Suivi de progression pour import asynchrone
  async startProgressTracking(jobId, progressUrl) {
    const pollInterval = 2000 // 2 secondes
    
    const checkProgress = async () => {
      try {
        const response = await fetch(progressUrl)
        const progress = await response.json()

        if (response.ok) {
          this.updateProgress(progress)
          
          if (progress.status === 'completed') {
            this.showSuccess(`Import terminé: ${progress.success_count}/${progress.total_count} éléments importés`)
          } else if (progress.status === 'failed') {
            this.showError(`Import échoué: ${progress.error_message}`)
          } else {
            // Continuer le polling
            setTimeout(checkProgress, pollInterval)
          }
        } else {
          this.showError('Erreur lors du suivi de progression')
        }
      } catch (error) {
        this.showError(`Erreur de suivi: ${error.message}`)
      }
    }

    checkProgress()
  }

  // Export avec gestion CSP
  async startExport(event) {
    event.preventDefault()
    
    const exportUrl = event.target.href || this.exportUrlValue
    const includeAuditLogs = event.target.dataset.includeAuditLogs === 'true'
    
    this.showProgress("Génération de l'export...", 50)

    try {
      const url = new URL(exportUrl)
      if (includeAuditLogs) {
        url.searchParams.set('include_audit_logs', 'true')
      }

      // Utiliser une approche compatible CSP pour le téléchargement
      const response = await fetch(url.toString())
      
      if (response.ok) {
        const blob = await response.blob()
        this.downloadBlob(blob, this.generateExportFilename(includeAuditLogs))
        this.showSuccess("Export terminé avec succès")
      } else {
        const error = await response.text()
        this.showError(`Erreur d'export: ${error}`)
      }
    } catch (error) {
      this.showError(`Erreur lors de l'export: ${error.message}`)
    }
  }

  // Téléchargement compatible CSP
  downloadBlob(blob, filename) {
    try {
      // Méthode compatible CSP avec blob URLs
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      
      // Déclencher le téléchargement
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      
      // Nettoyer l'URL
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error("Erreur téléchargement:", error)
      this.showCSPWarning()
    }
  }

  // Génération du nom de fichier d'export
  generateExportFilename(includeAuditLogs) {
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:-]/g, '')
    const type = includeAuditLogs ? 'rgpd_complete' : 'standard'
    return `projet_export_${type}_${timestamp}.json`
  }

  // Mise à jour de la progression
  updateProgress(progress) {
    const percentage = progress.progress_percentage || 0
    this.showProgress(progress.current_step || 'En cours...', percentage)
    
    if (progress.warnings && progress.warnings.length > 0) {
      console.warn("Avertissements d'import:", progress.warnings)
    }
  }

  // Interface utilisateur - Messages de statut
  updateStatus(message, type = 'info') {
    if (this.hasStatusTarget) {
      this.statusTarget.textContent = message
      this.statusTarget.className = `text-sm mt-2 ${this.getStatusClasses(type)}`
    }
  }

  showProgress(message, percentage) {
    this.updateStatus(message, 'info')
    
    if (this.hasProgressBarTarget) {
      // Utiliser le contrôleur progress-bar pour éviter les violations CSP
      const progressBarController = this.application.getControllerForElementAndIdentifier(
        this.progressBarTarget, 'progress-bar'
      )
      if (progressBarController) {
        progressBarController.setWidth(percentage)
      } else {
        // Fallback CSP-compatible
        this.progressBarTarget.style.setProperty('--progress-width', `${percentage}%`)
        this.progressBarTarget.classList.add('progress-bar-width')
      }
      this.progressBarTarget.parentElement.classList.remove('hidden')
    }
  }

  showSuccess(message) {
    this.updateStatus(message, 'success')
    this.hideProgressBar()
  }

  showError(message) {
    this.updateStatus(message, 'error')
    this.hideProgressBar()
  }

  showCSPWarning() {
    this.showError("Les téléchargements sont bloqués par les politiques de sécurité. Contactez l'administrateur.")
  }

  // Test de compatibilité CSP et affichage d'avertissement utilisateur
  testCSPCompatibilityAndWarn() {
    try {
      // Tester le support des blob URLs
      const testBlob = new Blob(['test'], { type: 'text/plain' })
      const testUrl = URL.createObjectURL(testBlob)
      URL.revokeObjectURL(testUrl)
      console.log('✅ Import/Export: Blob URLs supportées par CSP')
    } catch (error) {
      console.warn('⚠️ Import/Export: Blob URLs bloquées par CSP:', error)
      
      // Afficher un avertissement à l'utilisateur
      this.displayCSPWarningToUser()
    }
  }

  // Affichage d'un avertissement CSP à l'utilisateur
  displayCSPWarningToUser() {
    const warningDiv = document.createElement('div')
    warningDiv.className = 'mt-4 p-3 bg-red-50 border-l-4 border-red-400'
    warningDiv.innerHTML = `
      <div class="flex">
        <div class="ml-3">
          <p class="text-sm text-red-700">
            <strong>Avertissement :</strong> Les téléchargements d'export peuvent être bloqués par les politiques de sécurité de votre navigateur.
          </p>
        </div>
      </div>
    `
    
    // Ajouter l'avertissement au conteneur
    if (this.element) {
      this.element.appendChild(warningDiv)
    }
  }

  hideProgressBar() {
    if (this.hasProgressBarTarget) {
      setTimeout(() => {
        this.progressBarTarget.parentElement.classList.add('hidden')
      }, 3000)
    }
  }

  // Utilitaires
  getStatusClasses(type) {
    const classes = {
      info: 'text-blue-600',
      success: 'text-green-600',
      error: 'text-red-600',
      warning: 'text-yellow-600'
    }
    return classes[type] || classes.info
  }

  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }
};
