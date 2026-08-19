import { Controller } from "@hotwired/stimulus"

// Connects to data-controller="webauthn"
export default class extends Controller {
  static targets = [
    "registerButton", 
    "authenticateButton", 
    "status", 
    "emailInput", 
    "nicknameInput",
    "credentialsList"
  ]
  
  static values = {
    registerUrl: String,
    authenticateUrl: String,
    csrfToken: String
  }

  connect() {
    // Vérifier le support WebAuthn
    if (!this.isWebAuthnSupported()) {
      this.showError("Votre navigateur ne supporte pas l'authentification par passkey")
      this.disableButtons()
      return
    }

    // Vérifier HTTPS en production
    if (!this.isSecureContext()) {
      this.showError("L'authentification par passkey nécessite HTTPS")
      this.disableButtons()
      return
    }

    this.showStatus("Prêt pour l'authentification par passkey", "success")
  }

  async register() {
    if (!this.validateRegistration()) return

    try {
      this.setLoading(true, "Préparation de l'enregistrement...")
      
      const nickname = this.hasNicknameInputTarget ? 
        this.nicknameInputTarget.value || `Passkey ${new Date().toLocaleDateString()}` :
        `Passkey ${new Date().toLocaleDateString()}`
      
      // Étape 1: Obtenir les options d'enregistrement
      const beginResponse = await this.fetchWithAuth('/api/webauthn/register_begin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ nickname })
      })

      if (!beginResponse.ok) {
        const error = await beginResponse.json()
        throw new Error(error.error || 'Erreur lors de la préparation')
      }

      const { options, challenge } = await beginResponse.json()
      
      // Convertir les données pour WebAuthn
      const createOptions = {
        ...options,
        challenge: this.base64UrlToArrayBuffer(challenge),
        user: {
          ...options.user,
          id: this.stringToArrayBuffer(options.user.id)
        },
        excludeCredentials: options.excludeCredentials?.map(cred => ({
          ...cred,
          id: this.base64UrlToArrayBuffer(cred.id)
        })) || []
      }

      this.showStatus("Utilisez votre authenticateur...", "info")

      // Étape 2: Créer le credential avec WebAuthn
      const credential = await navigator.credentials.create({
        publicKey: createOptions
      })

      if (!credential) {
        throw new Error("Aucun credential créé")
      }

      this.showStatus("Finalisation de l'enregistrement...", "info")

      // Étape 3: Envoyer le credential au serveur
      const completeResponse = await this.fetchWithAuth('/api/webauthn/register_complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          credential: this.credentialToJSON(credential),
          nickname
        })
      })

      if (!completeResponse.ok) {
        const error = await completeResponse.json()
        throw new Error(error.error || 'Erreur lors de l\'enregistrement')
      }

      const result = await completeResponse.json()
      this.showSuccess(`Passkey "${result.credential.nickname}" enregistrée avec succès!`)
      
      // Réinitialiser le formulaire
      if (this.hasNicknameInputTarget) {
        this.nicknameInputTarget.value = ""
      }
      
      // Recharger la liste des credentials si disponible
      this.refreshCredentialsList()

    } catch (error) {
      console.error('Erreur WebAuthn registration:', error)
      
      if (error.name === 'NotAllowedError') {
        this.showError("Enregistrement annulé ou non autorisé")
      } else if (error.name === 'InvalidStateError') {
        this.showError("Cette passkey est déjà enregistrée")
      } else if (error.name === 'NotSupportedError') {
        this.showError("Authenticateur non supporté")
      } else {
        this.showError(`Erreur: ${error.message}`)
      }
    } finally {
      this.setLoading(false)
    }
  }

  async authenticate() {
    if (!this.validateAuthentication()) return

    try {
      this.setLoading(true, "Préparation de l'authentification...")
      
      const email = this.hasEmailInputTarget ? this.emailInputTarget.value?.trim() : ''
      
      // Étape 1: Obtenir les options d'authentification
      const beginResponse = await this.fetchWithAuth('/api/webauthn/authenticate_begin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email })
      })

      if (!beginResponse.ok) {
        const error = await beginResponse.json()
        throw new Error(error.error || 'Erreur lors de la préparation')
      }

      const { options, challenge } = await beginResponse.json()
      
      // Convertir les données pour WebAuthn
      const getOptions = {
        ...options,
        challenge: this.base64UrlToArrayBuffer(challenge),
        allowCredentials: options.allowCredentials?.map(cred => ({
          ...cred,
          id: this.base64UrlToArrayBuffer(cred.id)
        })) || []
      }

      this.showStatus("Utilisez votre authenticateur...", "info")

      // Étape 2: Obtenir l'assertion avec WebAuthn
      const credential = await navigator.credentials.get({
        publicKey: getOptions
      })

      if (!credential) {
        throw new Error("Aucun credential obtenu")
      }

      this.showStatus("Finalisation de l'authentification...", "info")

      // Étape 3: Envoyer l'assertion au serveur
      const completeResponse = await this.fetchWithAuth('/api/webauthn/authenticate_complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          credential: this.credentialToJSON(credential)
        })
      })

      if (!completeResponse.ok) {
        const error = await completeResponse.json()
        throw new Error(error.error || 'Erreur lors de l\'authentification')
      }

      const result = await completeResponse.json()
      this.showSuccess("Authentification réussie!")
      
      // Rediriger après succès
      if (result.redirect_url) {
        window.location.href = result.redirect_url
      } else {
        window.location.reload()
      }

    } catch (error) {
      console.error('Erreur WebAuthn authentication:', error)
      
      if (error.name === 'NotAllowedError') {
        this.showError("Authentification annulée ou non autorisée")
      } else if (error.name === 'InvalidStateError') {
        this.showError("Aucune passkey disponible")
      } else if (error.name === 'NotSupportedError') {
        this.showError("Authenticateur non supporté")
      } else {
        this.showError(`Erreur: ${error.message}`)
      }
    } finally {
      this.setLoading(false)
    }
  }

  // Méthodes utilitaires

  isWebAuthnSupported() {
    return window.PublicKeyCredential && 
           navigator.credentials && 
           navigator.credentials.create && 
           navigator.credentials.get
  }

  isSecureContext() {
    return window.isSecureContext || window.location.hostname === 'localhost'
  }

  validateRegistration() {
    if (!this.hasRegisterButtonTarget) {
      console.warn('No register button found - registration not available on this page')
      return false
    }
    return true
  }

  validateAuthentication() {
    if (!this.hasAuthenticateButtonTarget) {
      console.warn('No authenticate button found - authentication not available on this page')
      return false
    }
    
    if (this.hasEmailInputTarget && !this.emailInputTarget.value?.trim()) {
      this.showError("Veuillez saisir votre email")
      this.emailInputTarget.focus()
      return false
    }
    
    return true
  }

  setLoading(loading, message = "") {
    const buttons = []
    if (this.hasRegisterButtonTarget) buttons.push(this.registerButtonTarget)
    if (this.hasAuthenticateButtonTarget) buttons.push(this.authenticateButtonTarget)
    
    buttons.forEach(button => {
      button.disabled = loading
      if (loading) {
        button.classList.add('opacity-50', 'cursor-not-allowed')
      } else {
        button.classList.remove('opacity-50', 'cursor-not-allowed')
      }
    })

    if (message) {
      this.showStatus(message, loading ? "info" : "")
    }
  }

  showStatus(message, type = "") {
    if (!this.hasStatusTarget) return

    this.statusTarget.textContent = message
    this.statusTarget.className = `mt-2 text-sm ${this.getStatusClasses(type)}`
    
    // Auto-hide success messages
    if (type === "success") {
      setTimeout(() => {
        if (this.statusTarget.textContent === message) {
          this.statusTarget.textContent = ""
        }
      }, 3000)
    }
  }

  showError(message) {
    this.showStatus(message, "error")
  }

  showSuccess(message) {
    this.showStatus(message, "success")
  }

  getStatusClasses(type) {
    switch (type) {
      case "error":
        return "text-red-600 bg-red-50 border border-red-200 rounded-md p-2"
      case "success":
        return "text-green-600 bg-green-50 border border-green-200 rounded-md p-2"
      case "info":
        return "text-blue-600 bg-blue-50 border border-blue-200 rounded-md p-2"
      default:
        return "text-gray-600"
    }
  }

  disableButtons() {
    const buttons = []
    if (this.hasRegisterButtonTarget) buttons.push(this.registerButtonTarget)
    if (this.hasAuthenticateButtonTarget) buttons.push(this.authenticateButtonTarget)
    
    buttons.forEach(button => {
      button.disabled = true
      button.classList.add('opacity-50', 'cursor-not-allowed')
    })
  }

  async fetchWithAuth(url, options = {}) {
    const csrfToken = this.csrfTokenValue || 
                     document.querySelector('meta[name="csrf-token"]')?.getAttribute('content')
    
    return fetch(url, {
      ...options,
      headers: {
        'X-CSRF-Token': csrfToken,
        ...options.headers
      }
    })
  }

  refreshCredentialsList() {
    if (this.hasCredentialsListTarget) {
      // Déclencher un rafraîchissement de la liste si elle existe
      const event = new CustomEvent('webauthn:credential-added')
      this.credentialsListTarget.dispatchEvent(event)
    }
  }

  // Utilitaires de conversion WebAuthn

  base64UrlToArrayBuffer(base64Url) {
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const binaryString = window.atob(base64)
    const bytes = new Uint8Array(binaryString.length)
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i)
    }
    return bytes.buffer
  }

  arrayBufferToBase64Url(buffer) {
    const bytes = new Uint8Array(buffer)
    let binaryString = ''
    for (let i = 0; i < bytes.byteLength; i++) {
      binaryString += String.fromCharCode(bytes[i])
    }
    return window.btoa(binaryString)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '')
  }

  stringToArrayBuffer(str) {
    const encoder = new TextEncoder()
    return encoder.encode(str).buffer
  }

  credentialToJSON(credential) {
    return {
      id: credential.id,
      rawId: this.arrayBufferToBase64Url(credential.rawId),
      type: credential.type,
      response: {
        clientDataJSON: this.arrayBufferToBase64Url(credential.response.clientDataJSON),
        ...(credential.response.attestationObject ? {
          attestationObject: this.arrayBufferToBase64Url(credential.response.attestationObject)
        } : {}),
        ...(credential.response.authenticatorData ? {
          authenticatorData: this.arrayBufferToBase64Url(credential.response.authenticatorData),
          signature: this.arrayBufferToBase64Url(credential.response.signature),
          userHandle: credential.response.userHandle ? 
            this.arrayBufferToBase64Url(credential.response.userHandle) : null
        } : {})
      }
    }
  }
};
