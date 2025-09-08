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
      { color: '#ffffff', label: '0.0' },
      { color: '#ccffcc', label: '0.2' },
      { color: '#99ff99', label: '0.4' },
      { color: '#66ff66', label: '0.6' },
      { color: '#00cc00', label: '0.8' },
      { color: '#006600', label: '1.0' }
    ],
    'NDVI Post-fire': [
      { color: '#ffffff', label: '0.0' },
      { color: '#ccffcc', label: '0.2' },
      { color: '#99ff99', label: '0.4' },
      { color: '#66ff66', label: '0.6' },
      { color: '#00cc00', label: '0.8' },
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
      { color: '#ffffff', label: '-1.0' },
      { color: '#ffcccc', label: '-0.5' },
      { color: '#ff9999', label: '0.0' },
      { color: '#ff6666', label: '0.5' },
      { color: '#ff0000', label: '1.0' }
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

export function createOpacitySlider(layerName, layer, maps, overlays, allLayers) {
  const slidersContainer = document.getElementById('opacity-sliders');
  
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
}