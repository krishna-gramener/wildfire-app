// Import utility functions
import { createOpacitySlider, updateLastUpdatedDate, createDynamicLegend } from './utils.js';

// Replace this with your own Client ID
const CLIENT_ID = "1038234555082-e0ie48v2qi6tb8e04oetkdstjqkksdfq.apps.googleusercontent.com";

function authenticate(callback) {
    ee.data.authenticateViaOauth(
      CLIENT_ID,
      () => {
        console.log("Auth successful");
        ee.initialize(null, null, callback, (err) => {
          console.error("EE init error", err);
        });
      },
      (err) => console.error("Auth error", err),
      null,
      () => console.log("OAuth flow started")
    );
  }
  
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
    var preStart = '2022-11-01';
    var preEnd   = '2022-11-30';
    var postStart = '2023-01-25';
    var postEnd   = '2023-02-10';
  
    // Cloud mask
    function maskS2clouds(image) {
      var qa = image.select('QA60');
      var cloudBitMask = 1 << 10;
      var cirrusBitMask = 1 << 11;
      var mask = qa.bitwiseAnd(cloudBitMask).eq(0).and(
                 qa.bitwiseAnd(cirrusBitMask).eq(0));
      return image.updateMask(mask).divide(10000);
    }
  
    // Sentinel collections
    var preImage = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
        .filterBounds(aoi).filterDate(preStart, preEnd).map(maskS2clouds).median();
    var postImage = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
        .filterBounds(aoi).filterDate(postStart, postEnd).map(maskS2clouds).median();
  
    // Indices
    var preNDVI = preImage.normalizedDifference(['B8','B4']).rename('NDVI_pre');
    var postNDVI = postImage.normalizedDifference(['B8','B4']).rename('NDVI_post');
    var preNBR = preImage.normalizedDifference(['B8','B12']).rename('NBR_pre');
    var postNBR = postImage.normalizedDifference(['B8','B12']).rename('NBR_post');
    var dNBR = preNBR.subtract(postNBR).rename('dNBR');
  
    var burnSeverity = dNBR.expression(
      "(b('dNBR') < 0.1) ? 0" +
      ": (b('dNBR') < 0.27) ? 1" +
      ": (b('dNBR') < 0.44) ? 2" +
      ": (b('dNBR') < 0.66) ? 3" +
      ": 4"
    ).rename('BurnClass');
  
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
    addEeLayer(preNBR.clip(aoi), {min:-1,max:1,palette:['brown','white','green']}, "NBR Pre-fire");
    addEeLayer(postNBR.clip(aoi), {min:-1,max:1,palette:['brown','white','green']}, "NBR Post-fire");
    addEeLayer(dNBR.clip(aoi), {min:-1,max:1,palette:['white','red']}, "dNBR");
    addEeLayer(burnSeverity.clip(aoi), {
      min:0, max:4,
      palette:['#00FF00','#FFFF00','#FFA500','#FF0000','#7a0000']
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
    
    // Layer control
    // Increase timeout to ensure all Earth Engine layers are loaded
    setTimeout(() => {
      console.log('Adding layer control with overlays:', Object.keys(overlays));
      const layerControl = L.control.layers(basemaps, overlays).addTo(map);
      
      // Add event listeners to update the legend when layers change
      map.on('overlayadd', function(e) {
        // Layer was added to the map, update the legend
        updateLegendForActiveLayer();
      });
      
      map.on('overlayremove', function(e) {
        // Layer was removed from the map, update the legend
        updateLegendForActiveLayer();
      });
      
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
      
      // Create right map
      maps.right = L.map('map-right', {
        fullscreenControl: true,
        fullscreenControlOptions: {
          position: 'topleft',
          title: 'View Fullscreen',
          titleCancel: 'Exit Fullscreen'
        }
      }).setView(map.getCenter(), map.getZoom());
      
      // Add satellite layer to both maps by default
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
      }).addTo(maps.left);
      
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
      }).addTo(maps.right);
      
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
      L.control.layers(allLayers.basemaps, leftOverlays).addTo(maps.left);
      L.control.layers(allLayers.basemaps, rightOverlays).addTo(maps.right);
      
      // Add event listeners for comparison maps to update legends
      maps.left.on('overlayadd', function(e) {
        // Create a separate legend for the left map
        createDynamicLegend(e.name, 'left');
      });
      
      maps.right.on('overlayadd', function(e) {
        // Create a separate legend for the right map
        createDynamicLegend(e.name, 'right');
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
    
    // Function to update the legend when layers change
    function updateLegendForActiveLayer() {
      // Check which layer is active
      let activeLayerName = null;
      
      // Priority order for layers (if multiple are active)
      const layerPriority = [
        'Burn Severity',
        'dNBR',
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