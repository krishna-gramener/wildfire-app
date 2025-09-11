// Import utility functions
import { createOpacitySlider, updateLastUpdatedDate, createDynamicLegend, OpacityControl } from './utils.js';
import { authenticate } from './auth.js';
// Replace this with your own Client ID

function initMap() {
    // Define AOI
    var aoi = ee.FeatureCollection("projects/lucid-inquiry-460511-i7/assets/Wildfire_bunguran_natuna");
    
    // Store maps and layers globally for comparison feature
    var maps = {
      main: null,
      left: null,
      right: null
    };
    var allLayers = {};
  
    // Dates
    var preStart  = '2023-05-01';
    var preEnd    = '2023-07-30';
    var postStart = '2023-12-01';
    var postEnd   = '2024-03-31';
  
    // SCL-based mask function
    function maskS2SCL(image) {
      var scl = image.select('SCL');
      
      // Valid land: vegetation(4), bare soil(5), urban(6)
      var valid = scl.eq(4).or(scl.eq(5)).or(scl.eq(6));
      
      // Exclude water (1,2), shadow(3), clouds(7–9), snow(10,11)
      var mask = valid
        .and(scl.neq(1))
        .and(scl.neq(2))
        .and(scl.neq(3))
        .and(scl.neq(7))
        .and(scl.neq(8))
        .and(scl.neq(9))
        .and(scl.neq(10))
        .and(scl.neq(11));
      
      return image.updateMask(mask).divide(10000);
    }
  
    // Sentinel collections
    var preImage = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
        .filterBounds(aoi).filterDate(preStart, preEnd).map(maskS2SCL).median();
    var postImage = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
        .filterBounds(aoi).filterDate(postStart, postEnd).map(maskS2SCL).median();

    // Indices
    var preNDVI = preImage.normalizedDifference(['B8','B4']).rename('NDVI_pre');
    var postNDVI = postImage.normalizedDifference(['B8','B4']).rename('NDVI_post');
    var preNBR = preImage.normalizedDifference(['B8','B12']).rename('NBR_pre');
    var postNBR = postImage.normalizedDifference(['B8','B12']).rename('NBR_post');
    var dNBR = preNBR.subtract(postNBR).rename('dNBR');
  
    var burnSeverity = dNBR.expression(
      "(b('dNBR') <= 0.1) ? 0" +   
      ": (b('dNBR') > 0.1 && b('dNBR') <= 0.27) ? 1" + 
      ": (b('dNBR') > 0.27 && b('dNBR') <= 0.44) ? 2" + 
      ": (b('dNBR') > 0.44) ? 3" +                     
      ": 0"
    ).rename('BurnClass');
    
    // Land mask (remove ocean)
    var worldcover = ee.ImageCollection("ESA/WorldCover/v100").first();
    var landMask = worldcover.neq(80); // 80 = water
    burnSeverity = burnSeverity.updateMask(landMask);
    preNDVI = preNDVI.updateMask(landMask);
    postNDVI = postNDVI.updateMask(landMask);
    dNBR = dNBR.updateMask(landMask);
  
    // Init Leaflet
    var map = L.map('map', {
      fullscreenControl: true,
      fullscreenControlOptions: {
        position: 'topleft',
        title: 'View Fullscreen',
        titleCancel: 'Exit Fullscreen'
      }
    }).setView([3.95, 108.2], 10);
    
    // Store the main map reference
    maps.main = map;
    
    // Add coordinate display control to main map
    L.control.coordinates({
      position: "bottomleft",
      decimals: 5,
      decimalSeperator: ".",
      labelTemplateLat: "Lat: {y}",
      labelTemplateLng: "Lng: {x}",
      enableUserInput: false,
      useDMS: false,
      useLatLngOrder: true,
      markerType: L.marker,
      markerProps: {}
    }).addTo(map);
    
    // We'll add the opacity control after layers are added to the map

    
    // Basemaps
    var basemaps = {};
    
    // Satellite map (ESRI World Imagery)
    var satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
    });
    basemaps["Satellite"] = satelliteLayer;
      
    // Normal map (OpenStreetMap)
    basemaps["Normal Map"] = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    });
    
    // Add the satellite layer to the map by default
    satelliteLayer.addTo(map);
    
    // Store base layers for reuse
    allLayers.basemaps = basemaps;

  
    // Overlay layers
    var overlays = {};
    allLayers.overlays = overlays;
  
    function addEeLayer(eeImage, visParams, name, addByDefault=false) {
      try {
        eeImage.getMap(visParams, function(tileLayer) {
          console.log('Layer created:', name);
          var eeLayer = L.tileLayer(tileLayer.urlFormat, {
            attribution: "Google Earth Engine",
            opacity: 0.7
          });
          overlays[name] = eeLayer;
          
          // Store the URL for reuse in comparison maps
          if (!allLayers.urls) allLayers.urls = {};
          allLayers.urls[name] = tileLayer.urlFormat;
          
          if (addByDefault) eeLayer.addTo(map);
          
          // Create opacity slider for this layer
          createOpacitySlider(name, eeLayer, maps, overlays, allLayers);
        });
      } catch (error) {
        console.error('Error creating layer:', name, error);
      }
    }
    
    // Function createOpacitySlider has been moved to utils.js

    // Add layers
    addEeLayer(preNDVI.clip(aoi), {min:0,max:1,palette:['white','green']}, "NDVI Pre-fire");
    addEeLayer(postNDVI.clip(aoi), {min:0,max:1,palette:['white','green']}, "NDVI Post-fire");
    // addEeLayer(preNBR.clip(aoi), {min:-1,max:1,palette:['brown','white','green']}, "NBR Pre-fire");
    // addEeLayer(postNBR.clip(aoi), {min:-1,max:1,palette:['brown','white','green']}, "NBR Post-fire");
    // addEeLayer(dNBR.clip(aoi), {min:-1,max:1,palette:['white','red']}, "dNBR");
    addEeLayer(burnSeverity.clip(aoi), {
      min:0, max:3,
      palette:['#ffffff','#fff5ba','#ff8c00','#ff0000']
    }, "Burn Severity", true);
  
    // Initialize FeatureGroup to store editable layers
    var drawnItems = new L.FeatureGroup();
    map.addLayer(drawnItems);
    
    // Add Return to AOI button
    var returnToAoiControl = L.control({position: 'topleft'});
    
    returnToAoiControl.onAdd = function(map) {
      var div = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
      var button = L.DomUtil.create('a', 'return-to-aoi-btn', div);
      button.href = '#';
      button.title = 'Return to Area of Interest';
      button.innerHTML = '<i class="fa fa-home"></i>';
      button.style.fontSize = '18px';
      button.style.textAlign = 'center';
      button.style.lineHeight = '30px';
      
      L.DomEvent.on(button, 'click', function(e) {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        // Get the bounds of the AOI and fit the map to it
        aoi.geometry().bounds().evaluate(function(bounds) {
          const sw = [bounds.coordinates[0][0][1], bounds.coordinates[0][0][0]];
          const ne = [bounds.coordinates[0][2][1], bounds.coordinates[0][2][0]];
          map.fitBounds([sw, ne]);
        });
      });
      
      return div;
    };
    
    returnToAoiControl.addTo(map);
    
    // Initialize draw control
    var drawControl = new L.Control.Draw({
      position: 'topleft',
      draw: {
        polyline: {
          shapeOptions: {
            color: '#f357a1',
            weight: 3
          }
        },
        polygon: {
          allowIntersection: false,
          drawError: {
            color: '#e1e100',
            message: '<strong>Error:</strong> Shape edges cannot cross!'
          },
          shapeOptions: {
            color: '#3388ff'
          }
        },
        circle: false, // Disable circle drawing
        rectangle: {
          shapeOptions: {
            color: '#ff4444'
          }
        },
        marker: true,
        circlemarker: false // Disable circle marker
      },
      edit: {
        featureGroup: drawnItems,
        remove: true
      }
    });
    map.addControl(drawControl);
    
    // Event handler for when a shape is created
    map.on(L.Draw.Event.CREATED, function(e) {
      var type = e.layerType;
      var layer = e.layer;
      
      // Add information to the layer
      if (type === 'marker') {
        layer.bindPopup('Marker: ' + layer.getLatLng().toString());
      } else if (type === 'polygon') {
        layer.bindPopup('Area: ' + L.GeometryUtil.geodesicArea(layer.getLatLngs()[0]).toFixed(2) + ' m²');
      } else if (type === 'polyline') {
        var distance = 0;
        var latlngs = layer.getLatLngs();
        for (var i = 0; i < latlngs.length - 1; i++) {
          distance += latlngs[i].distanceTo(latlngs[i + 1]);
        }
        layer.bindPopup('Distance: ' + distance.toFixed(2) + ' m');
      } else if (type === 'rectangle') {
        var bounds = layer.getBounds();
        layer.bindPopup('Rectangle: ' + bounds.getNorthWest().toString() + ' to ' + bounds.getSouthEast().toString());
      }
      
      // Add the layer to the feature group
      drawnItems.addLayer(layer);
      
      console.log('Shape created:', type);
    });
    
    // Event handler for when a shape is edited
    map.on(L.Draw.Event.EDITED, function(e) {
      var layers = e.layers;
      console.log('Layers edited:', layers);
    });
    
    // Event handler for when a shape is deleted
    map.on(L.Draw.Event.DELETED, function(e) {
      var layers = e.layers;
      console.log('Layers deleted:', layers);
    });
    
    // Fire marker coordinates
    const fireLocations = [
      [4.00374, 108.04333],
      [3.80271, 108.31708],
      [3.87688, 108.10736],
      [4.05394, 108.21868]
    ];
    
    // Create a feature group for fire markers
    const fireMarkers = L.featureGroup();
    
    // Create custom fire icon
    const fireIcon = L.divIcon({
      html: '🔥',
      className: 'fire-marker',
      iconSize: [25, 25],
      iconAnchor: [12, 12]
    });
    
    // Add fire markers to the map
    fireLocations.forEach(location => {
      L.marker(location, { icon: fireIcon }).addTo(fireMarkers);
    });
    
    // Fire markers toggle button
    let fireMarkersVisible = false;
    const fireMarkersLeft = L.featureGroup();
    const fireMarkersRight = L.featureGroup();
    
    // Add fire markers to comparison maps
    fireLocations.forEach(location => {
      L.marker(location, { icon: fireIcon }).addTo(fireMarkersLeft);
      L.marker(location, { icon: fireIcon }).addTo(fireMarkersRight);
    });
    
    document.getElementById('fire-markers-toggle').addEventListener('click', function() {
      if (fireMarkersVisible) {
        // Remove from main map
        map.removeLayer(fireMarkers);
        
        // Remove from comparison maps if they exist
        if (maps.left) maps.left.removeLayer(fireMarkersLeft);
        if (maps.right) maps.right.removeLayer(fireMarkersRight);
        
        this.classList.remove('active');
      } else {
        // Add to main map
        fireMarkers.addTo(map);
        
        // Add to comparison maps if they exist
        if (maps.left) fireMarkersLeft.addTo(maps.left);
        if (maps.right) fireMarkersRight.addTo(maps.right);
        
        this.classList.add('active');
      }
      fireMarkersVisible = !fireMarkersVisible;
    });
    
    // Layer control
    // Increase timeout to ensure all Earth Engine layers are loaded
    setTimeout(() => {
      console.log('Adding layer control with overlays:', Object.keys(overlays));
      const layerControl = L.control.layers(basemaps, overlays).addTo(map);
      
      // Add event listeners to update the legend and opacity controls when layers change
      map.on('overlayadd', function(e) {
        // Layer was added to the map, update the legend
        updateLegendForActiveLayer();
        
        // Update opacity control
        if (map.opacityControl) {
          console.log('Layer added, updating opacity sliders:', e.name);
          map.opacityControl.updateSliders();
        }
      });
      
      map.on('overlayremove', function(e) {
        // Layer was removed from the map, update the legend
        updateLegendForActiveLayer();
        
        // Update opacity control
        if (map.opacityControl) {
          console.log('Layer removed, updating opacity sliders:', e.name);
          map.opacityControl.updateSliders();
        }
      });
      
      // Add opacity control to main map after layers are added
      map.opacityControl = new OpacityControl({
        position: 'topright',
        maps: maps,
        overlays: overlays,
        allLayers: allLayers
      }).addTo(map);
      
      console.log('Added opacity control to main map after layers');
      
      // Force update of opacity sliders
      if (map.opacityControl) {
        console.log('Forcing update of opacity sliders after initialization');
        map.opacityControl.updateSliders();
      }
      
      // Initialize the legend with the default active layer (Burn Severity)
      updateLegendForActiveLayer();
      
      // Set the last updated date
      updateLastUpdatedDate();
      
      // Make the compare button active once layers are loaded
      document.getElementById('compare-button').disabled = false;
      
      // Log available layers for debugging
      console.log('Available layers for comparison:', allLayers.urls ? Object.keys(allLayers.urls) : 'None');
    }, 5000);
    
    // Function updateLastUpdatedDate has been moved to utils.js
    
    // Initialize comparison maps
    function initComparisonMaps() {
      // Create left map
      maps.left = L.map('map-left', {
        fullscreenControl: true,
        fullscreenControlOptions: {
          position: 'topleft',
          title: 'View Fullscreen',
          titleCancel: 'Exit Fullscreen'
        }
      }).setView(map.getCenter(), map.getZoom());
      
      // Add coordinate display to left map
      L.control.coordinates({
        position: "bottomleft",
        decimals: 5,
        decimalSeperator: ".",
        labelTemplateLat: "Lat: {y}",
        labelTemplateLng: "Lng: {x}",
        enableUserInput: false,
        useDMS: false,
        useLatLngOrder: true,
        markerType: L.marker,
        markerProps: {}
      }).addTo(maps.left);
      
      // Create right map
      maps.right = L.map('map-right', {
        fullscreenControl: true,
        fullscreenControlOptions: {
          position: 'topleft',
          title: 'View Fullscreen',
          titleCancel: 'Exit Fullscreen'
        }
      }).setView(map.getCenter(), map.getZoom());
      
      // Add coordinate display to right map
      L.control.coordinates({
        position: "bottomleft",
        decimals: 5,
        decimalSeperator: ".",
        labelTemplateLat: "Lat: {y}",
        labelTemplateLng: "Lng: {x}",
        enableUserInput: false,
        useDMS: false,
        useLatLngOrder: true,
        markerType: L.marker,
        markerProps: {}
      }).addTo(maps.right);
      
      // Create basemap layers for comparison maps
      const leftBasemaps = {};
      const rightBasemaps = {};
      
      // Create identical basemap options for both comparison maps
      Object.keys(allLayers.basemaps).forEach(basemapName => {
        // For left map
        leftBasemaps[basemapName] = L.tileLayer(allLayers.basemaps[basemapName]._url, {
          attribution: allLayers.basemaps[basemapName].options.attribution
        });
        
        // For right map
        rightBasemaps[basemapName] = L.tileLayer(allLayers.basemaps[basemapName]._url, {
          attribution: allLayers.basemaps[basemapName].options.attribution
        });
      });
      
      // Add default satellite layer to both maps
      leftBasemaps["Satellite"].addTo(maps.left);
      rightBasemaps["Satellite"].addTo(maps.right);
      
      // Add layer controls to both maps
      const leftOverlays = {};
      const rightOverlays = {};
      
      // Check if we have stored URLs for the Earth Engine layers
      if (allLayers.urls) {
        // Create layers for both maps using the stored URLs
        Object.keys(allLayers.urls).forEach(layerName => {
          const urlFormat = allLayers.urls[layerName];
          
          leftOverlays[layerName] = L.tileLayer(urlFormat, {
            attribution: "Google Earth Engine",
            opacity: 0.7
          });
          
          rightOverlays[layerName] = L.tileLayer(urlFormat, {
            attribution: "Google Earth Engine",
            opacity: 0.7
          });
        });
      }
      
      // Add layer controls
      L.control.layers(leftBasemaps, leftOverlays).addTo(maps.left);
      L.control.layers(rightBasemaps, rightOverlays).addTo(maps.right);
      
      // Add opacity controls to both maps
      maps.left.opacityControl = new OpacityControl({
        position: 'topright',
        maps: maps,
        overlays: leftOverlays,
        allLayers: allLayers
      }).addTo(maps.left);
      
      maps.right.opacityControl = new OpacityControl({
        position: 'topright',
        maps: maps,
        overlays: rightOverlays,
        allLayers: allLayers
      }).addTo(maps.right);
      
      // Add event listeners for comparison maps to update legends and opacity controls
      maps.left.on('overlayadd', function(e) {
        // Create a separate legend for the left map
        createDynamicLegend(e.name, 'left');
        
        // Update opacity control
        if (maps.left.opacityControl) {
          maps.left.opacityControl.updateSliders();
        }
      });
      
      maps.left.on('overlayremove', function(e) {
        // Update opacity control
        if (maps.left.opacityControl) {
          maps.left.opacityControl.updateSliders();
        }
      });
      
      maps.right.on('overlayadd', function(e) {
        // Create a separate legend for the right map
        createDynamicLegend(e.name, 'right');
        
        // Update opacity control
        if (maps.right.opacityControl) {
          maps.right.opacityControl.updateSliders();
        }
      });
      
      maps.right.on('overlayremove', function(e) {
        // Update opacity control
        if (maps.right.opacityControl) {
          maps.right.opacityControl.updateSliders();
        }
      });
      
      // Add default layers to comparison maps
      if (leftOverlays["NDVI Pre-fire"]) {
        leftOverlays["NDVI Pre-fire"].addTo(maps.left);
      } else {
        console.warn("NDVI Pre-fire layer not available for left map");
      }
      
      if (rightOverlays["NDVI Post-fire"]) {
        rightOverlays["NDVI Post-fire"].addTo(maps.right);
      } else {
        console.warn("NDVI Post-fire layer not available for right map");
      }
      
      // Sync map movements
      maps.left.on('move', function() {
        maps.right.setView(maps.left.getCenter(), maps.left.getZoom(), {
          animate: false
        });
      });
      
      maps.right.on('move', function() {
        maps.left.setView(maps.right.getCenter(), maps.right.getZoom(), {
          animate: false
        });
      });
    }
    
    // Hide fullscreen comparison button initially
    const fullscreenCompareButton = document.getElementById('fullscreen-compare-button');
    fullscreenCompareButton.style.display = 'none';
    
    // Setup comparison button
    document.getElementById('compare-button').addEventListener('click', function() {
      const mapContainer = document.getElementById('map');
      const comparisonContainer = document.getElementById('comparison-container');
      
      if (comparisonContainer.style.display === 'none') {
        // Check if Earth Engine layers are ready
        if (!allLayers.urls || Object.keys(allLayers.urls).length === 0) {
          alert("Please wait for all layers to load before comparing maps.");
          return;
        }
        
        // Switch to comparison view
        mapContainer.style.display = 'none';
        comparisonContainer.style.display = 'flex';
        this.innerHTML = '<i class="fas fa-map"></i>';
        
        // Show fullscreen comparison button in comparison mode
        fullscreenCompareButton.style.display = 'inline-block';
        
        // Hide the main map legend
        const mainLegend = document.querySelector('#map .legend-container');
        if (mainLegend) mainLegend.style.display = 'none';
        
        // Initialize comparison maps if not already done
        if (!maps.left || !maps.right) {
          initComparisonMaps();
        } else {
          // Update the view to match the main map
          maps.left.setView(map.getCenter(), map.getZoom());
          maps.right.setView(map.getCenter(), map.getZoom());
          
          // Update legends for comparison maps if the maps are initialized
          if (maps.left && maps.right) {
            // Check if we have overlay collections defined
            const leftOverlaysExist = typeof leftOverlays !== 'undefined';
            const rightOverlaysExist = typeof rightOverlays !== 'undefined';
            
            if (leftOverlaysExist) {
              // Find active layers on left map
              let leftActiveLayer = null;
              for (const layerName in leftOverlays) {
                if (maps.left.hasLayer(leftOverlays[layerName])) {
                  leftActiveLayer = layerName;
                  break;
                }
              }
              
              // Update left map legend
              if (leftActiveLayer) createDynamicLegend(leftActiveLayer, 'left');
            }
            
            if (rightOverlaysExist) {
              // Find active layers on right map
              let rightActiveLayer = null;
              for (const layerName in rightOverlays) {
                if (maps.right.hasLayer(rightOverlays[layerName])) {
                  rightActiveLayer = layerName;
                  break;
                }
              }
              
              // Update right map legend
              if (rightActiveLayer) createDynamicLegend(rightActiveLayer, 'right');
            }
          }
        }
      } else {
        // Switch back to single map view
        mapContainer.style.display = 'block';
        comparisonContainer.style.display = 'none';
        this.innerHTML = '<i class="fas fa-columns"></i>';
        
        // Hide fullscreen comparison button in single map mode
        fullscreenCompareButton.style.display = 'none';
        
        // Update the main map view to match the comparison maps
        if (maps.left) {
          map.setView(maps.left.getCenter(), maps.left.getZoom());
        }
        
        // Hide comparison legends if they exist
        const leftLegend = document.querySelector('#map-left .comparison-legend');
        const rightLegend = document.querySelector('#map-right .comparison-legend');
        if (leftLegend) leftLegend.style.display = 'none';
        if (rightLegend) rightLegend.style.display = 'none';
        
        // Update the main map legend based on active layers
        updateLegendForActiveLayer();
      }
      
      // Invalidate size to ensure proper rendering after display changes
      setTimeout(function() {
        if (maps.main) maps.main.invalidateSize();
        if (maps.left) maps.left.invalidateSize();
        if (maps.right) maps.right.invalidateSize();
      }, 100);
    });
    
    // Function createDynamicLegend has been moved to utils.js
    
    // Setup fullscreen comparison button
    document.getElementById('fullscreen-compare-button').addEventListener('click', function() {
      const mapContainer = document.getElementById('map');
      const comparisonContainer = document.getElementById('comparison-container');
      
      // Check if Earth Engine layers are ready
      if (!allLayers.urls || Object.keys(allLayers.urls).length === 0) {
        alert("Please wait for all layers to load before comparing maps.");
        return;
      }
      
      // Switch to comparison view
      mapContainer.style.display = 'none';
      comparisonContainer.style.display = 'flex';
      document.getElementById('compare-button').innerHTML = '<i class="fas fa-map"></i>';
      
      // Hide the main map legend
      const mainLegend = document.querySelector('#map .legend-container');
      if (mainLegend) mainLegend.style.display = 'none';
      
      // Initialize comparison maps if not already done
      if (!maps.left || !maps.right) {
        initComparisonMaps();
      } else {
        // Update the view to match the main map
        maps.left.setView(map.getCenter(), map.getZoom());
        maps.right.setView(map.getCenter(), map.getZoom());
        
        // Update legends for comparison maps
        if (maps.left && maps.right) {
          // Find active layers and update legends
          updateComparisonLegends();
        }
      }
      
      // Request fullscreen for the comparison container
      if (comparisonContainer.requestFullscreen) {
        comparisonContainer.requestFullscreen();
      } else if (comparisonContainer.webkitRequestFullscreen) { /* Safari */
        comparisonContainer.webkitRequestFullscreen();
      } else if (comparisonContainer.msRequestFullscreen) { /* IE11 */
        comparisonContainer.msRequestFullscreen();
      }
      
      // Add event listener for fullscreen change
      document.addEventListener('fullscreenchange', handleFullscreenChange);
      document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.addEventListener('mozfullscreenchange', handleFullscreenChange);
      document.addEventListener('MSFullscreenChange', handleFullscreenChange);
    });
    
    // Handle fullscreen change
    function handleFullscreenChange() {
      const comparisonContainer = document.getElementById('comparison-container');
      
      // Check if we're still in fullscreen mode
      if (!document.fullscreenElement && 
          !document.webkitFullscreenElement && 
          !document.mozFullScreenElement && 
          !document.msFullscreenElement) {
        
        // Resize maps when exiting fullscreen
        if (maps.left) maps.left.invalidateSize();
        if (maps.right) maps.right.invalidateSize();
      } else {
        // Resize maps when entering fullscreen
        setTimeout(function() {
          if (maps.left) maps.left.invalidateSize();
          if (maps.right) maps.right.invalidateSize();
        }, 100);
      }
    }
    
    // Helper function to update comparison legends
    function updateComparisonLegends() {
      // Check if we have overlay collections defined
      const leftOverlaysExist = typeof leftOverlays !== 'undefined';
      const rightOverlaysExist = typeof rightOverlays !== 'undefined';
      
      if (leftOverlaysExist) {
        // Find active layers on left map
        let leftActiveLayer = null;
        for (const layerName in leftOverlays) {
          if (maps.left.hasLayer(leftOverlays[layerName])) {
            leftActiveLayer = layerName;
            break;
          }
        }
        
        // Update left map legend
        if (leftActiveLayer) createDynamicLegend(leftActiveLayer, 'left');
      }
      
      if (rightOverlaysExist) {
        // Find active layers on right map
        let rightActiveLayer = null;
        for (const layerName in rightOverlays) {
          if (maps.right.hasLayer(rightOverlays[layerName])) {
            rightActiveLayer = layerName;
            break;
          }
        }
        
        // Update right map legend
        if (rightActiveLayer) createDynamicLegend(rightActiveLayer, 'right');
      }
    }
    
    // Function to update the legend when layers change
    function updateLegendForActiveLayer() {
      // Check which layer is active
      let activeLayerName = null;
      
      // Priority order for layers (if multiple are active)
      const layerPriority = [
        'Burn Severity',
        // 'dNBR',
        'NBR Post-fire',
        'NBR Pre-fire',
        'NDVI Post-fire',
        'NDVI Pre-fire'
      ];
      
      // Find the highest priority active layer
      for (const layerName of layerPriority) {
        if (overlays[layerName] && map.hasLayer(overlays[layerName])) {
          activeLayerName = layerName;
          break;
        }
      }
      
      // Update the legend based on the active layer
      createDynamicLegend(activeLayerName);
    }
  }
  
  // Start
  authenticate(initMap);