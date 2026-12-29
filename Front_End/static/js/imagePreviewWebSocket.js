const imageInput = document.getElementById('imageInput');
const imageForm = document.getElementById('imageForm');
const preview = document.getElementById('preview');




//const ws = new WebSocket('ws://localhost:5001/ws');
const ws = new WebSocket('wss://pharmacompare-3a46.onrender.com/ws');

//htps://pharmacompare-3a46.onrender.com

let localClientId = null;
/*
(function() {
 */
// 3. RECEIVING messages from the server
// This is the most important part for you: reacting to server data
ws.onmessage = function(event) {
    const serverMessage = event.data;
    //alert(serverMessage)
    let serverJson;
    try {
        serverJson = JSON.parse(serverMessage);
    } catch (e) {
        console.error("Failed to parse server message as JSON:", serverMessage, e);
        return;  // Stop if the message isn't valid JSON
    }
    console.log("Message received from server: " + serverMessage);
    const keys = Object.keys(serverJson);
    if (serverJson.hasOwnProperty('type')) {
        console.log("The 'type' key exists!");
        //alert(serverJson['type'])
        if (serverJson['type'] === 'client_id') {
            //alert(serverJson['data'])
            localClientId = serverJson['data']
            const client_id_v = serverJson['data']
            alert("cleint id is: "+ client_id_v)

        } else if (serverJson['type'] === 'update') {
            console.log("Update payload:", serverJson);
            alert("Update: " + serverJson['data']);

            // Example if your WebSocket update includes lat & lng:
            if (serverJson.lat != null && serverJson.lng != null) {
                const pos = { lat: Number(serverJson.lat), lng: Number(serverJson.lng) };
                const mapEl = document.getElementById('pharmacyMap');
                if (mapEl) {
                    mapEl.center = pos;
                }
            }
        }
    }

    // You can do anything you want with the message here!
};



imageInput.addEventListener('change', function(event) {
    const file = event.target.files[0];
    if (!file) {
        preview.style.display = 'none';
        preview.src = '';
        return;
    }
    const reader = new FileReader();
    reader.onload = function(e) {
        preview.src = e.target.result;
        preview.style.display = 'block';
    }
    reader.readAsDataURL(file);
});


imageForm.addEventListener('submit', async function(event) {
    event.preventDefault(); // Prevent traditional form submission

    const file = imageInput.files[0];

    if (!file) {
        alert("Please select an image first.");
        return;
    }
    if (!localClientId) {
        alert("Cannot upload: Client ID not yet received from server. Please wait.");
        return;
    }

    // THE FIX: Use FormData to properly package the file for upload.
    // This is much better than Base64 for sending files.
    const formData = new FormData();
    formData.append("file", file);

    // THE CRITICAL FIX: Build the correct upload URL using our unique ID.
    // This tells the FastAPI server who we are.
    //const uploadUrl = `http://localhost:5001/upload/${localClientId}`;

    const uploadUrl = `https://pharmacompare-3a46.onrender.com/upload/${localClientId}`;

    console.log(`Uploading file to: ${uploadUrl}`);
    alert(`Uploading file to: ${uploadUrl}`);

    try {
        // Send the file DIRECTLY to the FastAPI server.
        const response = await fetch(uploadUrl, {
            method: 'POST',
            body: formData
            // NOTE: Do not set Content-Type header when using FormData with fetch.
            // The browser sets it correctly automatically.
        });

        const result = await response.json();

        if (response.status === 202) {
            // The server accepted our file. Now we just wait for the WebSocket message.
            console.log(result.message);
            alert("Upload accepted! Waiting for processing update via WebSocket.");
        } else {
            // The server rejected the upload immediately.
            console.error("Upload failed:", result.message);
            alert(`Upload failed: ${result.message}`);
        }
    } catch (error) {
        console.error("An error occurred during upload:", error);
        alert("An error occurred during upload. Check the console.   code 1");
    }
});



function waitForInnerMap(mapEl) {
    return new Promise((resolve) => {
        if (mapEl.innerMap) {
            resolve(mapEl.innerMap);
            return;
        }
        const timer = setInterval(() => {
            if (mapEl.innerMap) {
                clearInterval(timer);
                resolve(mapEl.innerMap);
            }
        }, 50);
    });
}
/*
// 建立自訂 HTML/SVG 圖釘，讓 hover 事件 100% 穩定
function createPinElement() {
    const el = document.createElement('div');
    el.className = 'pharmacy-pin-el';
    el.innerHTML = `
        <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M14 0C6.27 0 0 6.27 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.27 21.73 0 14 0Z" fill="#EA4335" stroke="#B31412" stroke-width="1.5"/>
            <circle cx="14" cy="13.5" r="5" fill="#FFFFFF"/>
        </svg>
    `;
    return el;
}
*/
function createPinElement(fee) {
    const el = document.createElement('div');
    el.className = 'pharmacy-pin-el';
    if (fee !== null && fee !== undefined && fee !== '') {
        const formatted = typeof fee === 'number' ? `$${fee.toFixed(2)}` : fee;
        el.classList.add('pharmacy-price-badge');
        el.textContent = formatted;
    } else {
        el.innerHTML = `
            <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M14 0C6.27 0 0 6.27 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.27 21.73 0 14 0Z" fill="#EA4335" stroke="#B31412" stroke-width="1.5"/>
                <circle cx="14" cy="13.5" r="5" fill="#FFFFFF"/>
            </svg>
        `;
    }
    return el;
}
function getDistanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getNumericPrice(fee) {
    if (fee === null || fee === undefined || fee === '') {
        return Number.POSITIVE_INFINITY;
    }
    const num = Number(fee);
    return Number.isNaN(num) ? Number.POSITIVE_INFINITY : num;
}

function getNumericFee(fee) {
    if (fee === null || fee === undefined || fee === '') {
        return Number.POSITIVE_INFINITY;
    }
    const num = Number(fee);
    return Number.isNaN(num) ? Number.POSITIVE_INFINITY : num;
}


async function initPharmacyMap() {
    const mapEl = document.getElementById('pharmacyMap');
    const dataEl = document.getElementById('pharmaciesData');
    const listEl = document.getElementById('pharmacyList');
    const filterEl = document.getElementById('distanceFilter');
    const useLocationBtn = document.getElementById('useLocationBtn');
    const locationStatusEl = document.getElementById('locationStatus');

    if (!mapEl || !dataEl) return;

    await customElements.whenDefined('gmp-map');
    const innerMap = await waitForInnerMap(mapEl);

    const { InfoWindow } = await google.maps.importLibrary('maps');
    const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');

    const pharmacies = JSON.parse(dataEl.textContent || '[]');
    const infoWindow = new InfoWindow({
        headerDisabled: true,
        disableAutoPan: true
    });

    let referenceLocation = { lat: 43.6532, lng: -79.3832 };
    let pinnedMarker = null;
    let activeIndex = null;
    let hideTimer = null;

    function cancelHide() {
        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }
    }

    function scheduleHide() {
        cancelHide();
        hideTimer = setTimeout(() => {
            if (!pinnedMarker) {
                infoWindow.close();
            }
        }, 200);
    }

    function buildPopupCard(p) {
        const card = document.createElement('div');
        card.className = 'custom-popup';

        const textWrap = document.createElement('div');
        const titleEl = document.createElement('div');
        titleEl.className = 'popup-title';
        titleEl.textContent = p.name || 'Pharmacy';

        const addrEl = document.createElement('div');
        addrEl.className = 'popup-address';
        addrEl.textContent = p.address || '';

        textWrap.append(titleEl, addrEl);

        if (p.fee !== null && p.fee !== undefined && p.fee !== '') {
            const feeEl = document.createElement('div');
            feeEl.className = 'popup-fee';
            const formattedFee = typeof p.fee === 'number'
                ? `$${p.fee.toFixed(2)}`
                : p.fee;
            feeEl.textContent = p.fee_date
                ? `Fee: ${formattedFee} (${p.fee_date})`
                : `Fee: ${formattedFee}`;
            textWrap.append(feeEl);
        }

        const linkEl = document.createElement('a');
        linkEl.className = 'popup-btn';
        linkEl.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.lat},${p.lng}`)}`;
        linkEl.target = '_blank';
        linkEl.rel = 'noopener noreferrer';
        linkEl.title = '在 Google Maps 開啟';
        linkEl.textContent = '↗';

        card.append(textWrap, linkEl);
        card.addEventListener('pointerenter', cancelHide);
        card.addEventListener('pointerleave', scheduleHide);

        return card;
    }

    function highlightSidebarCard(index, scrollIntoView = false) {
        activeIndex = index;
        if (!listEl) return;

        listEl.querySelectorAll('.pharmacy-card').forEach((card) => {
            const isMatch = Number(card.dataset.index) === index;
            card.classList.toggle('active', isMatch);
            if (isMatch && scrollIntoView) {
                card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });
    }

    function showPopup(marker, pharmacy, pin, index) {
        cancelHide();
        if (pin) {
            pinnedMarker = marker;
            highlightSidebarCard(index, true);
        }
        infoWindow.setContent(buildPopupCard(pharmacy));
        infoWindow.open({
            map: innerMap,
            anchor: marker,
            shouldFocus: false
        });
    }

    innerMap.addListener('click', (event) => {
        if (event.placeId) {
            event.stop();
        }
        pinnedMarker = null;
        activeIndex = null;
        infoWindow.close();
        highlightSidebarCard(null, false);
    });

    const list = pharmacies.length > 0
        ? pharmacies
        : [{ name: 'Pharmacy', address: '', lat: 43.59536, lng: -79.7856 }];

    // 將每個藥局資料與對應的地圖 marker 一起保存
    const entries = list.map((p, index) => {
        const pinEl = createPinElement(p.fee);
        const marker = new AdvancedMarkerElement({
            map: innerMap,
            position: { lat: Number(p.lat), lng: Number(p.lng) },
            content: pinEl,
            gmpClickable: true
        });

        pinEl.addEventListener('pointerenter', () => {
            if (pinnedMarker && pinnedMarker !== marker) return;
            showPopup(marker, p, false, index);
        });
        pinEl.addEventListener('pointerleave', scheduleHide);

        marker.addEventListener('gmp-click', () => {
            if (pinnedMarker === marker) {
                pinnedMarker = null;
                activeIndex = null;
                infoWindow.close();
                highlightSidebarCard(null, false);
            } else {
                showPopup(marker, p, true, index);
            }
        });

        return { pharmacy: p, marker, index };
    });

    function renderPharmacyList() {
        if (!listEl) return;

        const withDistance = entries.map((entry) => ({
            ...entry,
            distanceKm: getDistanceKm(
                referenceLocation.lat,
                referenceLocation.lng,
                Number(entry.pharmacy.lat),
                Number(entry.pharmacy.lng)
            )
        }));

        // 步驟 1：先依距離由近到遠排序，方便篩選出最近的藥局
        withDistance.sort((a, b) => a.distanceKm - b.distanceKm);

        const filterMode = filterEl ? filterEl.value : 'nearest_10';
        let nearest = withDistance;

        if (filterMode === 'nearest_5') {
            nearest = withDistance.slice(0, 5);
        } else if (filterMode === 'nearest_10') {
            nearest = withDistance.slice(0, 10);
        } else if (filterMode === 'km_10') {
            nearest = withDistance.filter((item) => item.distanceKm <= 10);
        } else if (filterMode === 'km_25') {
            nearest = withDistance.filter((item) => item.distanceKm <= 25);
        }
        const keptIndexes = new Set(nearest.map((item) => item.index));
        const filteredOut = withDistance.filter((item) => !keptIndexes.has(item.index));
        // 步驟 2：將篩選出的最近藥局依價格（fee）由低到高排序，價格相同時以距離較近者優先
        nearest.sort((a, b) => {
            const feeDiff = getNumericFee(a.pharmacy.fee) - getNumericFee(b.pharmacy.fee);
            if (feeDiff !== 0) return feeDiff;
            return a.distanceKm - b.distanceKm;
        });

        listEl.innerHTML = '';

        if (nearest.length === 0) {
            const emptyEl = document.createElement('li');
            emptyEl.className = 'pharmacy-empty';
            emptyEl.textContent = 'No pharmacies found within this range.';
            listEl.appendChild(emptyEl);
            return;
        }

        nearest.forEach(({ pharmacy, marker, index, distanceKm }) => {
            const li = document.createElement('li');
            li.className = 'pharmacy-card';
            li.dataset.index = index;
            if (activeIndex === index) {
                li.classList.add('active');
            }

            const infoDiv = document.createElement('div');
            infoDiv.className = 'pharmacy-card-info';

            const nameDiv = document.createElement('div');
            nameDiv.className = 'pharmacy-card-name';
            nameDiv.textContent = pharmacy.name || 'Pharmacy';

            const addrDiv = document.createElement('div');
            addrDiv.className = 'pharmacy-card-address';
            addrDiv.textContent = pharmacy.address || 'Address unavailable';

            const metaDiv = document.createElement('div');
            metaDiv.className = 'pharmacy-card-meta';
            metaDiv.textContent = `${distanceKm.toFixed(1)} km away`;

            infoDiv.append(nameDiv, addrDiv, metaDiv);

            const priceSpan = document.createElement('span');
            priceSpan.className = 'pharmacy-card-price';
            if (pharmacy.fee !== null && pharmacy.fee !== undefined && pharmacy.fee !== '') {
                priceSpan.textContent = typeof pharmacy.fee === 'number'
                    ? `$${pharmacy.fee.toFixed(2)}`
                    : pharmacy.fee;
            } else {
                priceSpan.textContent = 'N/A';
                priceSpan.classList.add('no-fee');
            }

            li.append(infoDiv, priceSpan);

            li.addEventListener('click', () => {
                const pos = { lat: Number(pharmacy.lat), lng: Number(pharmacy.lng) };
                innerMap.panTo(pos);
                if (innerMap.getZoom() < 12) {
                    innerMap.setZoom(12);
                }
                showPopup(marker, pharmacy, true, index);
            });

            listEl.appendChild(li);
        });
    }

    function requestUserLocation() {
        if (!navigator.geolocation) {
            if (locationStatusEl) {
                locationStatusEl.textContent = 'Geolocation not supported; using Toronto center.';
            }
            return;
        }

        if (locationStatusEl) {
            locationStatusEl.textContent = 'Finding your location...';
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                referenceLocation = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                innerMap.panTo(referenceLocation);
                if (locationStatusEl) {
                    locationStatusEl.textContent = 'Sorted by lowest fee near your location';
                }
                renderPharmacyList();
            },
            () => {
                if (locationStatusEl) {
                    locationStatusEl.textContent = 'Location permission denied; using Toronto center.';
                }
                renderPharmacyList();
            },
            { enableHighAccuracy: false, timeout: 8000 }
        );
    }

    if (filterEl) {
        filterEl.addEventListener('change', renderPharmacyList);
    }
    if (useLocationBtn) {
        useLocationBtn.addEventListener('click', requestUserLocation);
    }

    // 先用預設中心點立即渲染清單，再嘗試取得使用者目前定位
    renderPharmacyList();
    requestUserLocation();
}

    function getPharmaciesInMapArea() {
        const bounds = innerMap.getBounds();
        if (!bounds) {
            return { inMapArea: [], outsideMapArea: [] };
        }

        const inMapArea = [];
        const outsideMapArea = [];

        entries.forEach((entry) => {
            const pos = {
                lat: Number(entry.pharmacy.lat),
                lng: Number(entry.pharmacy.lng)
            };
            if (bounds.contains(pos)) {
                inMapArea.push(entry);
            } else {
                outsideMapArea.push(entry);
            }
        });

    return { inMapArea, outsideMapArea };
}

const searchInput = document.getElementById('drugSearchInput');
const searchBySelect = document.getElementById('searchBy');
const resultsList = document.getElementById('drugResults');
const selectedDrugDiv = document.getElementById('selectedDrug');

let debounceTimer = null;

if (searchInput) {
    searchInput.addEventListener('input', () => {
        const query = searchInput.value.trim();
        const searchBy = searchBySelect ? searchBySelect.value : 'all';

        // Clear any ongoing timer (debounce so it doesn't query on every single keystroke)
        clearTimeout(debounceTimer);

        if (!query) {
            resultsList.innerHTML = '';
            resultsList.hidden = true;
            return;
        }

        debounceTimer = setTimeout(async () => {
            try {
                // *** THIS IS THE LINE THAT CALLS def search_drugs() ***
                const url = `/api/search_drugs?q=${encodeURIComponent(query)}&by=${encodeURIComponent(searchBy)}`;
                const response = await fetch(url);
                const drugs = await response.json();

                // Display the results in the dropdown list
                resultsList.innerHTML = '';
                if (drugs.length === 0) {
                    const li = document.createElement('li');
                    li.textContent = 'No matching drugs found.';
                    resultsList.appendChild(li);
                } else {
                    drugs.forEach((drug) => {
                        const li = document.createElement('li');
                        li.textContent = `${drug.brand_name} (DIN: ${drug.din || 'N/A'}) - ${drug.company_name || ''}`;
                        li.addEventListener('click', () => {
                            // When user selects a drug
                            selectedDrugDiv.hidden = false;
                            selectedDrugDiv.textContent = `Selected: ${drug.brand_name} (${drug.din})`;
                            resultsList.hidden = true;
                        });
                        resultsList.appendChild(li);
                    });
                }
                resultsList.hidden = false;
            } catch (err) {
                console.error("Failed to search drugs:", err);
            }
        }, 300); // 300ms delay after typing
    });
}

initPharmacyMap();