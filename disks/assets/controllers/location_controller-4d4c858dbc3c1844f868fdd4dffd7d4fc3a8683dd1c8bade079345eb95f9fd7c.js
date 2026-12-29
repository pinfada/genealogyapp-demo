import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["city", "country", "newcity", "newCityField", "newCountryField"]

  connect() {
    console.log("Controller > LocationController : ", this.element.dataset);
    let formType = this.element.dataset.formType
    this.loadCities(formType)
    if (formType !== 'cities') {
      this.checkNewCity()
    }
  }

  loadCities(formType) {
    let url = '/cities/json_data'
    
    if (formType === 'person') {
        const locationProject = this.element.dataset.locationProject
        url = `/projects/${locationProject}/people/json_data`
        console.log('url : ', url)
    } else if (formType === 'company') {
      url = '/companies/json_data'
    }

    fetch(url)
      .then(response => {
        if (!response.ok) {
          throw new Error('Network response was not ok ' + response.statusText)
        }
        return response.json()
      })
      .then(data => {
        this.cities = data
        this.countries = new Set(data.map(city => city.country))
        this.initializeAutocomplete()
      })
      .catch(error => console.error('There was a problem with the fetch operation:', error))
  }

  initializeAutocomplete() {
    this.setupCityAutocomplete()
    this.setupCountryAutocomplete()
  }


  setupCityAutocomplete() {
    const cityInput = this.cityTarget;
    cityInput.addEventListener("input", () => {
        const value = cityInput.value.toLowerCase()
        const suggestions = this.cities.filter(city =>
        city.name.toLowerCase().startsWith(value)
        )
        this.showSuggestions(cityInput, suggestions, "city")
    })
  }

  setupCountryAutocomplete() {
    this.countryTarget.addEventListener("input", () => {
      const value = this.countryTarget.value.toLowerCase()
      const suggestions = Array.from(this.countries).filter(country =>
        country.toLowerCase().startsWith(value)
      )
      this.showSuggestions(this.countryTarget, suggestions, "country")
    })
  }


  showSuggestions(target, suggestions, type) {
    const existingSuggestions = target.nextElementSibling
    if (existingSuggestions) {
      existingSuggestions.remove()
    }

    const uniqueSuggestions = [...new Set(suggestions.map(item => type === "city" ? item.name : item))]

    const suggestionsContainer = document.createElement("div")
    suggestionsContainer.classList.add("absolute", "bg-white", "shadow-lg", "rounded", "z-10", "max-h-48", "overflow-y-auto")

    uniqueSuggestions.forEach(item => {
      const suggestion = document.createElement("div")
      suggestion.textContent = item
      suggestion.classList.add("p-2", "cursor-pointer", "hover:bg-gray-200")
      suggestion.addEventListener("click", () => {
        target.value = suggestion.textContent
        if (type === "city") {
          const city = this.cities.find(city => city.name === suggestion.textContent)
          if (city) {
            this.countryTarget.value = city.country
          }
        } else if (type === "country") {
          this.cityTarget.value = ""
        }
        suggestionsContainer.innerHTML = ""
      })
      suggestionsContainer.appendChild(suggestion)
    })
    target.parentNode.appendChild(suggestionsContainer)
  }

  updateCountry(event) {
    const value = event.target.value.toLowerCase()
    if (this.cities !== null && this.cities !== '') {
        const city = this.cities.find(city => city.name.toLowerCase() === value)
        if (city) {
          this.countryTarget.value = city.country
        }
    }

  }

  updateCity(event) {
    const value = event.target.value.toLowerCase()
    const countryCities = this.cities.filter(city => city.country.toLowerCase() === value)
    if (countryCities.length > 0) {
      this.cityTarget.value = countryCities[0].name
    }
  }

  checkNewCity() {
    const citySelect = this.newcityTarget;
    const newCityField = this.newCityFieldTarget;
    const newCountryField = this.newCountryFieldTarget;

    citySelect.addEventListener('change', () => {
      if (citySelect.value === 'add_new_city') {
        newCityField.style.display = 'block';
        newCountryField.style.display = 'block';
      } else {
        newCityField.style.display = 'none';
        newCountryField.style.display = 'none';
      }
    });
  }

};
