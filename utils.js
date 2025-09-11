/**
 * Creates a dynamic legend based on the active layer
 * @param {string} layerName - The name of the active layer
 * @param {string} mapType - The map type ('main', 'left', or 'right')
 */
export function createDynamicLegend(layerName, mapType = 'main') {
  // Define legend items for different layer types
  const legendData = {
    'Burn Severity': [
      { color: '#00FF00', label: 'Unburned' },
      { color: '#FFFF00', label: 'Low' },
      { color: '#FFA500', label: 'Mod-Low' },
      { color: '#FF0000', label: 'Mod-High' },
      { color: '#7a0000', label: 'High' }
    ],
    'NDVI Pre-fire': [
      { color: '#8b0000', label: '-1.0' },
      { color: '#d76c6c', label: '-0.5' },
      { color: '#ffffff', label: '0.0' },
      { color: '#ccffcc', label: '0.5' },
      { color: '#006600', label: '1.0' }
    ],
    'NDVI Post-fire': [
      { color: '#8b0000', label: '-1.0' },
      { color: '#d76c6c', label: '-0.5' },
      { color: '#ffffff', label: '0.0' },
      { color: '#ccffcc', label: '0.5' },
      { color: '#006600', label: '1.0' }
    ],
    'NBR Pre-fire': [
      { color: '#654321', label: '-1.0' },
      { color: '#a0522d', label: '-0.5' },
      { color: '#ffffff', label: '0.0' },
      { color: '#90ee90', label: '0.5' },
      { color: '#006400', label: '1.0' }
    ],
    'NBR Post-fire': [
      { color: '#654321', label: '-1.0' },
      { color: '#a0522d', label: '-0.5' },
      { color: '#ffffff', label: '0.0' },
      { color: '#90ee90', label: '0.5' },
      { color: '#006400', label: '1.0' }
    ],
    'dNBR': [
      { color: '#0000ff', label: '-2.0' },
      { color: '#80ccff', label: '-1.0' },
      { color: '#ffffff', label: '0.0' },
      { color: '#ffcccc', label: '1.0' },
      { color: '#ff0000', label: '2.0' }
    ]
  };
  
  // Determine which legend container to use based on the map type
  let legendSelector = '.legend-container';
  let legendItemsSelector = '.legend-items';
  
  // For comparison maps, we need to create or use separate legends
  if (mapType === 'left' || mapType === 'right') {
    // Check if we already have a legend for this comparison map
    const mapContainerId = `map-${mapType}`;
    const existingLegend = document.querySelector(`#${mapContainerId} .comparison-legend`);
    
    if (!existingLegend) {
      // Create a new legend for this comparison map
      const mapContainer = document.getElementById(mapContainerId);
      const newLegend = document.createElement('div');
      newLegend.className = 'legend-container comparison-legend';
      newLegend.innerHTML = `
        <h3>${layerName || 'Legend'}</h3>
        <div class="legend-items"></div>
      `;
      mapContainer.appendChild(newLegend);
    }
    
    legendSelector = `#${mapContainerId} .comparison-legend`;
    legendItemsSelector = `#${mapContainerId} .legend-items`;
  }
  
  // Get the legend container
  const legendContainer = document.querySelector(legendItemsSelector);
  const legendTitle = document.querySelector(`${legendSelector} h3`);
  
  if (!legendContainer) return; // Exit if container not found
  
  // Clear any existing content
  legendContainer.innerHTML = '';
  
  // Update the legend title based on the active layer
  if (legendTitle) {
    legendTitle.textContent = layerName || 'Legend';
  }
  
  // Get the legend items for the active layer
  const legendItems = legendData[layerName];
  
  // If no legend items are found for this layer, hide the legend
  if (!legendItems) {
    const legendElement = document.querySelector(legendSelector);
    if (legendElement) legendElement.style.display = 'none';
    return;
  }
  
  // Show the legend
  const legendElement = document.querySelector(legendSelector);
  if (legendElement) legendElement.style.display = 'block';
  
  // Create a single row for all legend items
  const legendRow = document.createElement('div');
  legendRow.className = 'legend-row';
  
  // Add legend items
  legendItems.forEach(item => {
    const legendItem = document.createElement('div');
    legendItem.className = 'legend-item';
    
    const colorDot = document.createElement('div');
    colorDot.className = 'color-dot';
    colorDot.style.backgroundColor = item.color;
    
    const label = document.createElement('span');
    label.className = 'legend-label';
    label.textContent = item.label;
    
    legendItem.appendChild(colorDot);
    legendItem.appendChild(label);
    
    legendRow.appendChild(legendItem);
  });
  
  legendContainer.appendChild(legendRow);
}

/**
 * Updates the last updated date display with the current date and time
 * @returns {void}
 */
export function updateLastUpdatedDate() {
  // Get current date
  const now = new Date();
  
  // Format the date as DD-MM-YYYY
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0'); // Months are 0-based
  const year = now.getFullYear();
  
  // Format the time as HH:MM
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  
  // Combine date and time
  const formattedDate = `${day}-${month}-${year} ${hours}:${minutes}`;
  
  // Update the element
  document.getElementById('last-updated-date').textContent = formattedDate;
}

// Custom Leaflet control for opacity sliders
export const OpacityControl = L.Control.extend({
  options: {
    position: 'topright',
    collapsed: true
  },
  
  initialize: function(options) {
    L.Util.setOptions(this, options);
    this.activeOverlays = {};
    this.maps = options.maps;
    this.overlays = options.overlays;
    this.allLayers = options.allLayers;
    this._expanded = !this.options.collapsed;
  },
  
  onAdd: function(map) {
    // Create main container
    const container = L.DomUtil.create('div', 'leaflet-control leaflet-control-opacity');
    
    // Create toggle button (similar to layer control)
    const toggleButton = L.DomUtil.create('a', 'leaflet-control-opacity-toggle', container);
    toggleButton.href = '#';
    toggleButton.title = 'Layer Opacity';
    toggleButton.innerHTML = '<span class="opacity-toggle-icon">⚙️</span>';
    
    // Create content container (will be shown/hidden)
    this._contentContainer = L.DomUtil.create('div', 'leaflet-control-opacity-content', container);
    this._contentContainer.style.backgroundColor = 'white';
    this._contentContainer.style.padding = '10px';
    this._contentContainer.style.borderRadius = '4px';
    this._contentContainer.style.boxShadow = '0 1px 5px rgba(0,0,0,0.4)';
    this._contentContainer.style.cursor = 'auto';
    this._contentContainer.style.width = '250px';
    this._contentContainer.style.display = this._expanded ? 'block' : 'none';
    
    // Create header
    const header = L.DomUtil.create('div', 'opacity-control-header', this._contentContainer);
    header.innerHTML = '<h6 style="margin: 0 0 8px 0;">Layer Opacity</h6>';
    
    // Create container for sliders
    this._slidersContainer = L.DomUtil.create('div', 'opacity-sliders', this._contentContainer);
    this._slidersContainer.style.maxHeight = '200px';
    this._slidersContainer.style.overflowY = 'auto';
    
    // Prevent click events from propagating to the map
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);
    
    // Add toggle functionality
    L.DomEvent.on(toggleButton, 'click', this._toggleExpanded, this);
    
    this._container = container;
    this._map = map;
    
    // Initialize with active overlays
    this.updateSliders();
    
    return container;
  },
  
  _toggleExpanded: function(e) {
    L.DomEvent.preventDefault(e);
    this._expanded = !this._expanded;
    this._contentContainer.style.display = this._expanded ? 'block' : 'none';
  },
  
  updateSliders: function() {
    try {
      console.log('Updating opacity sliders for map:', this._map ? this._map._container.id : 'unknown');
      
      // Clear existing sliders
      if (this._slidersContainer) {
        this._slidersContainer.innerHTML = '';
      }
      
      // Get active overlays
      const activeOverlays = {};
      const map = this._map;
      
      if (this.overlays && map) {
        console.log('Available overlays:', Object.keys(this.overlays));
        
        // Check all layers on the map
        map.eachLayer(function(layer) {
          // Go through our overlays and check if this layer matches any of them
          for (const name in this.overlays) {
            if (layer === this.overlays[name]) {
              console.log('Active layer found using eachLayer:', name);
              activeOverlays[name] = layer;
            }
          }
        }, this);
        
        // Also try the traditional method as backup
        for (const name in this.overlays) {
          if (map.hasLayer(this.overlays[name])) {
            console.log('Active layer found using hasLayer:', name);
            activeOverlays[name] = this.overlays[name];
          }
        }
      }
      
      // Log active overlays
      console.log('Active overlays:', Object.keys(activeOverlays));
      
      // Add sliders for active overlays
      for (const layerName in activeOverlays) {
        this._addSlider(layerName, activeOverlays[layerName]);
      }
      
      // Show or hide the content based on whether there are active overlays
      const hasActiveOverlays = Object.keys(activeOverlays).length > 0;
      console.log('Has active overlays:', hasActiveOverlays);
      
      // Always show the toggle button
      if (this._container) {
        // Make sure the container is always visible
        this._container.style.display = 'block';
        
        // Only hide content if no active overlays
        if (!hasActiveOverlays) {
          this._contentContainer.style.display = 'none';
          this._expanded = false;
        } else if (this._expanded) {
          // If there are active overlays and it was expanded, keep it expanded
          this._contentContainer.style.display = 'block';
        }
      }
    } catch (error) {
      console.error('Error updating opacity sliders:', error);
    }
  },
  
  _addSlider: function(layerName, layer) {
    try {
      // Create container for this slider
      const sliderContainer = L.DomUtil.create('div', 'opacity-slider-item', this._slidersContainer);
      sliderContainer.style.marginBottom = '10px';
      
      // Create label
      const label = L.DomUtil.create('div', 'opacity-label', sliderContainer);
      label.textContent = layerName;
      label.style.fontSize = '14px';
      label.style.marginBottom = '5px';
      
      // Create slider row
      const sliderRow = L.DomUtil.create('div', 'slider-row', sliderContainer);
      sliderRow.style.display = 'flex';
      sliderRow.style.alignItems = 'center';
      
      // Create slider
      const slider = L.DomUtil.create('input', 'opacity-slider', sliderRow);
      slider.type = 'range';
      slider.min = '0';
      slider.max = '100';
      slider.value = String(Math.round(layer.options.opacity * 100));
      slider.style.width = '180px';
      
      // Create value display
      const valueDisplay = L.DomUtil.create('span', 'opacity-value', sliderRow);
      valueDisplay.textContent = `${slider.value}%`;
      valueDisplay.style.marginLeft = '8px';
      valueDisplay.style.fontSize = '12px';
      valueDisplay.style.minWidth = '40px';
      valueDisplay.style.backgroundColor = '#0d6efd';
      valueDisplay.style.color = 'white';
      valueDisplay.style.padding = '2px 6px';
      valueDisplay.style.borderRadius = '4px';
      
      // Store references to avoid 'this' context issues
      const self = this;
      const currentMap = this._map;
      
      // Add event listener
      L.DomEvent.on(slider, 'input', function(e) {
        const opacityValue = parseInt(e.target.value) / 100;
        
        // Update the current map layer only
        if (layer) {
          layer.setOpacity(opacityValue);
        }
        
        // Update value display
        valueDisplay.textContent = `${e.target.value}%`;
      });
    } catch (error) {
      console.error('Error adding slider for layer:', layerName, error);
    }
  }
});

// Function to create opacity slider (legacy version for compatibility)
export function createOpacitySlider(layerName, layer, maps, overlays, allLayers) {
  try {
    // Check if we're using the new opacity controls
    if (maps && maps.main && maps.main.opacityControl) {
      // If the map has an opacity control, update it
      maps.main.opacityControl.updateSliders();
      
      // If comparison maps have opacity controls, update them too
      if (maps.left && maps.left.opacityControl) {
        maps.left.opacityControl.updateSliders();
      }
      
      if (maps.right && maps.right.opacityControl) {
        maps.right.opacityControl.updateSliders();
      }
      
      // Using new controls, so don't try to use the old container
      return;
    }
    
    // Legacy code path - only execute if the opacity-sliders container exists
    const slidersContainer = document.getElementById('opacity-sliders');
    if (!slidersContainer) {
      console.log('Opacity sliders container not found, skipping legacy slider creation');
      return;
    }
    
    // Create container for this slider
    const sliderContainer = document.createElement('div');
    sliderContainer.className = 'opacity-slider-container';
    sliderContainer.id = `opacity-control-${layerName.replace(/\s+/g, '-').toLowerCase()}`;
    
    // Create Bootstrap form elements
    const formGroup = document.createElement('div');
    formGroup.className = 'mb-2';
    
    // Create label with Bootstrap styling
    const label = document.createElement('label');
    label.className = 'form-label opacity-slider-label';
    label.textContent = layerName;
    
    // Create slider container with display value
    const sliderRow = document.createElement('div');
    sliderRow.className = 'd-flex align-items-center';
    
    // Create slider with Bootstrap styling
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = '70'; // Default opacity is 0.7
    slider.className = 'form-range opacity-slider';
    
    // Create value display with Bootstrap styling
    const valueDisplay = document.createElement('span');
    valueDisplay.className = 'badge bg-primary ms-2 opacity-value';
    valueDisplay.style.minWidth = '48px';
    valueDisplay.textContent = '70%';
    
    // Add event listener
    slider.addEventListener('input', function() {
      const opacityValue = parseInt(this.value) / 100;
      
      // Update the main map layer
      if (overlays[layerName]) {
        overlays[layerName].setOpacity(opacityValue);
      }
      
      // Update comparison map layers if they exist
      if (maps.left && maps.left._layers) {
        Object.values(maps.left._layers).forEach(mapLayer => {
          if (mapLayer.options && mapLayer.options.attribution === "Google Earth Engine" && 
              mapLayer._url && mapLayer._url.includes(allLayers.urls[layerName])) {
            mapLayer.setOpacity(opacityValue);
          }
        });
      }
      
      if (maps.right && maps.right._layers) {
        Object.values(maps.right._layers).forEach(mapLayer => {
          if (mapLayer.options && mapLayer.options.attribution === "Google Earth Engine" && 
              mapLayer._url && mapLayer._url.includes(allLayers.urls[layerName])) {
            mapLayer.setOpacity(opacityValue);
          }
        });
      }
      
      // Update value display
      valueDisplay.textContent = `${this.value}%`;
    });
    
    // Assemble the elements
    sliderRow.appendChild(slider);
    sliderRow.appendChild(valueDisplay);
    
    formGroup.appendChild(label);
    formGroup.appendChild(sliderRow);
    
    sliderContainer.appendChild(formGroup);
    slidersContainer.appendChild(sliderContainer);
  } catch (error) {
    console.error('Error in createOpacitySlider:', error);
  }
}