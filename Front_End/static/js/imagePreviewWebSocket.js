const imageInput = document.getElementById('imageInput');
const imageForm = document.getElementById('imageForm');
const preview = document.getElementById('preview');

const searchContainer = document.querySelector('.drug-search-container');
const searchInput = document.getElementById('drugSearchInput');
const searchBySelect = document.getElementById('searchBy');
const resultsList = document.getElementById('drugResults');
const selectedDrugDiv = document.getElementById('selectedDrug');
const selectedDrugText = document.getElementById('selectedDrugText');
const clearDrugBtn = document.getElementById('clearDrugBtn');
const drugQtyInput = document.getElementById('drugQtyInput');

let selectedDrug = null;
let selectedDrugPrices = {};
let refreshPharmacyView = () => {};
let debounceTimer = null;

//const ws = new WebSocket('ws://localhost:5001/ws');
const ws = new WebSocket('wss://pharmacompare-3a46.onrender.com/ws');

let localClientId = null;

ws.onmessage = function(event) {
    const serverMessage = event.data;
    let serverJson;
    try {
        serverJson = JSON.parse(serverMessage);
    } catch (e) {
        console.error("Failed to parse server message as JSON:", serverMessage, e);
        return;
    }
    console.log("Message received from server: " + serverMessage);
    if (serverJson.hasOwnProperty('type')) {
        if (serverJson['type'] === 'client_id') {
            localClientId = serverJson['data'];
            alert("cleint id is: " + localClientId);
        } else if (serverJson['type'] === 'update') {
            console.log("Update payload:", serverJson);
            alert("Update: " + serverJson['data']);

            if (serverJson.lat != null && serverJson.lng != null) {
                const pos = { lat: Number(serverJson.lat), lng: Number(serverJson.lng) };
                const mapEl = document.getElementById('pharmacyMap');
                if (mapEl) {
                    mapEl.center = pos;
                }
            }
        }
    }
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
    };
    reader.readAsDataURL(file);
});

imageForm.addEventListener('submit', async function(event) {
    event.preventDefault();

    const file = imageInput.files[0];
    if (!file) {
        alert("Please select an image first.");
        return;
    }
    if (!localClientId) {
        alert("Cannot upload: Client ID not yet received from server. Please wait.");
        return;
    }

    const formData = new FormData();
    formData.append("file", file);

    const uploadUrl = `https://pharmacompare-3a46.onrender.com/upload/${localClientId}`;
    console.log(`Uploading file to: ${uploadUrl}`);
    alert(`Uploading file to: ${uploadUrl}`);

    try {
        const response = await fetch(uploadUrl, {
            method: 'POST',
            body: formData
        });
        const result = await response.json();

        if (response.status === 202) {
            console.log(result.message);
            alert("Upload accepted! Waiting for processing update via WebSocket.");
        } else {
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

function updatePinElement(el, price) {
    if (price !== null && price !== undefined && price !== '' && !Number.isNaN(Number(price))) {
        el.classList.add('pharmacy-price-badge');
        el.textContent = `$${Number(price).toFixed(2)}`;
    } else {
        el.classList.remove('pharmacy-price-badge');
        el.innerHTML = `
            <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M14 0C6.27 0 0 6.27 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.27 21.73 0 14 0Z" fill="#EA4335" stroke="#B31412" stroke-width="1.5"/>
                <circle cx="14" cy="13.5" r="5" fill="#FFFFFF"/>
            </svg>
        `;
    }
}

function createPinElement(price) {
    const el = document.createElement('div');
    el.className = 'pharmacy-pin-el';
    updatePinElement(el, price);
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

function getNumericFee(fee) {
    if (fee === null || fee === undefined || fee === '') {
        return Number.POSITIVE_INFINITY;
    }
    const num = Number(fee);
    return Number.isNaN(num) ? Number.POSITIVE_INFINITY : num;
}

function getSelectedQty() {
    if (!drugQtyInput) return 1;
    const val = parseInt(drugQtyInput.value, 10);
    return Number.isFinite(val) && val >= 1 ? val : 1;
}

function getFeeOnlyPricing(pharmacy) {
    const fee = pharmacy.fee;
    const hasFee = fee !== null && fee !== undefined && fee !== '' && !Number.isNaN(Number(fee));
    const feeNum = hasFee ? Number(fee) : null;

    return {
        available: true,
        matchedMed: null,
        qty: 1,
        unitCost: null,
        cost: null,
        fee: feeNum,
        total: feeNum
    };
}

function getPharmacyPricing(pharmacy) {
    const base = getFeeOnlyPricing(pharmacy);
    if (!selectedDrug) {
        return base;
    }

    const matchedMed = selectedDrugPrices[pharmacy.ident];
    const hasCost =
        matchedMed &&
        matchedMed.cost !== null &&
        matchedMed.cost !== undefined &&
        matchedMed.cost !== '' &&
        !Number.isNaN(Number(matchedMed.cost));
    if (!matchedMed || !hasCost) {
        return {
            available: false,
            matchedMed: matchedMed || null,
            qty: 1,
            unitCost: null,
            cost: null,
            fee: base.fee,
            total: null
        };
    }

    const qty = getSelectedQty();
    const unitCost = Number(matchedMed.cost);
    const drugCost = unitCost * qty;
    const total = base.fee !== null ? drugCost + base.fee : drugCost;


    return {
        available: true,
        matchedMed,
        qty,
        unitCost,
        cost: drugCost,
        fee: base.fee,
        total
    };
}

async function initPharmacyMap() {
    const mapEl = document.getElementById('pharmacyMap');
    const dataEl = document.getElementById('pharmaciesData');
    const listEl = document.getElementById('pharmacyList');
    const filterEl = document.getElementById('distanceFilter');
    const useLocationBtn = document.getElementById('useLocationBtn');
    const locationStatusEl = document.getElementById('locationStatus');
    const sidebarHeadingEl = document.querySelector('.sidebar-header h2');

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
    let baseLocationStatusText = locationStatusEl
        ? locationStatusEl.textContent
        : 'Showing distances from Toronto center';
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

        const pricing = getPharmacyPricing(p);

        if (selectedDrug && pricing.available) {
            const breakdownEl = document.createElement('div');
            breakdownEl.className = 'popup-fee';
            const unitStr = pricing.unitCost !== null ? `$${pricing.unitCost.toFixed(2)}` : 'N/A';
            const costStr = pricing.cost !== null ? `$${pricing.cost.toFixed(2)}` : 'N/A';
            const feeStr = pricing.fee !== null ? `$${pricing.fee.toFixed(2)}` : 'N/A';
            const totalStr = pricing.total !== null ? `$${pricing.total.toFixed(2)}` : 'N/A';
            breakdownEl.textContent =
                `Drug (${pricing.qty} × ${unitStr}): ${costStr} + Fee: ${feeStr} = Total: ${totalStr}`;
            textWrap.append(breakdownEl);
        } else if (pricing.fee !== null) {
            const feeEl = document.createElement('div');
            feeEl.className = 'popup-fee';
            feeEl.textContent = p.fee_date
                ? `Fee: $${pricing.fee.toFixed(2)} (${p.fee_date})`
                : `Fee: $${pricing.fee.toFixed(2)}`;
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

        return { pharmacy: p, marker, pinEl, index };
    });

    function applyDistanceFilter(sortedByDistance, filterMode) {
        if (filterMode === 'nearest_5') {
            return sortedByDistance.slice(0, 5);
        }
        if (filterMode === 'nearest_10') {
            return sortedByDistance.slice(0, 10);
        }
        if (filterMode === 'km_10') {
            return sortedByDistance.filter((item) => item.distanceKm <= 10);
        }
        if (filterMode === 'km_25') {
            return sortedByDistance.filter((item) => item.distanceKm <= 25);
        }
        return sortedByDistance;
    }

    function renderPharmacyList() {
        if (!listEl) return;

        // Calculate distance & pricing for every pharmacy, sorted nearest first
        const withDistance = entries.map((entry) => ({
            ...entry,
            pricing: getPharmacyPricing(entry.pharmacy),
            distanceKm: getDistanceKm(
                referenceLocation.lat,
                referenceLocation.lng,
                Number(entry.pharmacy.lat),
                Number(entry.pharmacy.lng)
            )
        }));
        withDistance.sort((a, b) => a.distanceKm - b.distanceKm);

        const filterMode = filterEl ? filterEl.value : 'nearest_10';
        let nearest = [];
        let usingDrugMode = Boolean(selectedDrug);
        let fellBackToFeeOnly = false;
        let warningMessage = '';


        if (selectedDrug) {
            const withDrug = withDistance.filter((item) => item.pricing.available);
            nearest = applyDistanceFilter(withDrug, filterMode);

            // If NO pharmacy (in range) has this med, fall back to fee-only mode
            if (nearest.length === 0) {
                usingDrugMode = false;
                fellBackToFeeOnly = true;
                nearest = applyDistanceFilter(withDistance, filterMode).map((item) => ({
                    ...item,
                    pricing: getFeeOnlyPricing(item.pharmacy)
                }));
                warningMessage = withDrug.length === 0
                ? 'No drug cost available for this medication — showing dispensing fees only.'
                : 'No drug cost available within this distance range — showing dispensing fees only.';

            }
        } else {
            nearest = applyDistanceFilter(withDistance, filterMode);
        }

        // Update heading & status message
        if (sidebarHeadingEl) {
            sidebarHeadingEl.textContent = usingDrugMode
                ? 'Nearest Pharmacies (Lowest Cost + Fee)'
                : 'Nearest Pharmacies (Lowest Fee)';
        }
        if (locationStatusEl) {
            locationStatusEl.textContent = fellBackToFeeOnly
                ? 'No pharmacy in this range has this med — showing fee only'
                : baseLocationStatusText;
        }
        if (warningMessage) {
            drugWarningEl.textContent = `⚠ ${warningMessage}`;
            drugWarningEl.hidden = false;
        } else {
            drugWarningEl.textContent = '';
            drugWarningEl.hidden = true;
        }

        // Sort kept pharmacies by lowest total (cost+fee or fee-only), then distance
        nearest.sort((a, b) => {
            const totalDiff = getNumericFee(a.pricing.total) - getNumericFee(b.pricing.total);
            if (totalDiff !== 0) return totalDiff;
            return a.distanceKm - b.distanceKm;
        });

        // Sync map markers (show kept markers & update their price badges)
        const keptIndexes = new Set(nearest.map((item) => item.index));
        const pricingByIndex = new Map(nearest.map((item) => [item.index, item.pricing]));

        entries.forEach((entry) => {
            const isKept = keptIndexes.has(entry.index);
            entry.marker.map = isKept ? innerMap : null;
            if (isKept) {
                const p = pricingByIndex.get(entry.index);
                updatePinElement(entry.pinEl, p ? p.total : entry.pharmacy.fee);
            }
        });

        // Close or refresh open popup
        if (pinnedMarker) {
            if (!keptIndexes.has(activeIndex)) {
                pinnedMarker = null;
                activeIndex = null;
                infoWindow.close();
            } else {
                const activeEntry = entries[activeIndex];
                if (activeEntry) {
                    infoWindow.setContent(buildPopupCard(activeEntry.pharmacy));
                }
            }
        }

        // Render sidebar cards
        listEl.innerHTML = '';

        if (nearest.length === 0) {
            const emptyEl = document.createElement('li');
            emptyEl.className = 'pharmacy-empty';
            emptyEl.textContent = 'No pharmacies found within this range.';
            listEl.appendChild(emptyEl);
            return;
        }

        nearest.forEach(({ pharmacy, marker, index, distanceKm, pricing }) => {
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
            if (usingDrugMode) {
                const unitStr = pricing.unitCost !== null ? `$${pricing.unitCost.toFixed(2)}` : 'N/A';
                const costStr = pricing.cost !== null ? `$${pricing.cost.toFixed(2)}` : 'N/A';
                const feeStr = pricing.fee !== null ? `$${pricing.fee.toFixed(2)}` : 'N/A';
                metaDiv.textContent =
                    `${distanceKm.toFixed(1)} km • (${pricing.qty} × ${unitStr} = ${costStr}) + Fee ${feeStr}`;
            } else {
                metaDiv.textContent = `${distanceKm.toFixed(1)} km away`;
            }

            infoDiv.append(nameDiv, addrDiv, metaDiv);

            const priceSpan = document.createElement('span');
            priceSpan.className = 'pharmacy-card-price';
            if (pricing.total !== null) {
                priceSpan.textContent = `$${pricing.total.toFixed(2)}`;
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

    function getPharmaciesInMapArea() {
        const bounds = innerMap.getBounds();
        if (!bounds) {
            return { inMapArea: [], outsideMapArea: [] };
        }
        const inMapArea = [];
        const outsideMapArea = [];
        entries.forEach((entry) => {
            const pos = { lat: Number(entry.pharmacy.lat), lng: Number(entry.pharmacy.lng) };
            if (bounds.contains(pos)) {
                inMapArea.push(entry);
            } else {
                outsideMapArea.push(entry);
            }
        });
        return { inMapArea, outsideMapArea };
    }

    function requestUserLocation() {
        if (!navigator.geolocation) {
            baseLocationStatusText = 'Geolocation not supported; using Toronto center.';
            if (locationStatusEl) {
                locationStatusEl.textContent = baseLocationStatusText;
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
                baseLocationStatusText = 'Sorted by lowest price near your location';
                renderPharmacyList();
            },
            () => {
                baseLocationStatusText = 'Location permission denied; using Toronto center.';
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

    // Hook up top-level drug/qty controls to re-render the list & map
    refreshPharmacyView = renderPharmacyList;

    renderPharmacyList();
    requestUserLocation();
}

async function runDrugSearch() {
    if (!searchInput || !resultsList) return;

    const query = searchInput.value.trim();
    const searchBy = searchBySelect ? searchBySelect.value : 'all';

    if (!query) {
        resultsList.innerHTML = '';
        resultsList.hidden = true;
        return;
    }

    try {
        const url = `/api/search_drugs?q=${encodeURIComponent(query)}&by=${encodeURIComponent(searchBy)}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const drugs = await response.json();

        resultsList.innerHTML = '';

        if (drugs.length === 0) {
            const emptyLi = document.createElement('li');
            emptyLi.className = 'drug-result-empty';
            emptyLi.textContent = 'No matching drugs found.';
            resultsList.appendChild(emptyLi);
        } else {
            drugs.forEach((drug) => {
                const li = document.createElement('li');
                li.className = 'drug-result-item';

                const title = document.createElement('div');
                title.className = 'drug-result-title';
                title.textContent = drug.brand_name || 'Unknown Drug';

                const sub = document.createElement('div');
                sub.className = 'drug-result-sub';
                const parts = [];
                if (drug.din) parts.push(`DIN: ${drug.din}`);
                if (drug.drug_code != null) parts.push(`Code: ${drug.drug_code}`);
                if (drug.ingredients_text) parts.push(drug.ingredients_text);
                if (drug.company_name) parts.push(drug.company_name);
                sub.textContent = parts.join(' • ');

                li.append(title, sub);

                li.addEventListener('click', async () => {
                    selectedDrug = drug;
                    searchInput.value = drug.brand_name || drug.din || '';
                    resultsList.hidden = true;

                    if (selectedDrugDiv && selectedDrugText) {
                        selectedDrugDiv.hidden = false;
                        selectedDrugText.textContent =
                            `Selected: ${drug.brand_name || 'Drug'} ` +
                            `(DIN: ${drug.din || 'N/A'}, Code: ${drug.drug_code ?? 'N/A'})` +
                            (drug.ingredients_text ? ` — ${drug.ingredients_text}` : '');
                    }

                    try {
                        const res = await fetch(`/api/drug_prices?din=${encodeURIComponent(drug.din || '')}`);
                        if (selectedDrug !== drug) return; // Ignore stale response if user picked another drug
                        selectedDrugPrices = res.ok ? await res.json() : {};
                    } catch (err) {
                        console.error('Failed to fetch drug prices:', err);
                        if (selectedDrug !== drug) return;
                        selectedDrugPrices = {};
                    }

                    refreshPharmacyView();
                });

                resultsList.appendChild(li);
            });
        }

        resultsList.hidden = false;
    } catch (err) {
        console.error('Failed to search drugs:', err);
    }
}

if (searchInput) {
    searchInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(runDrugSearch, 300);
    });

    searchInput.addEventListener('focus', () => {
        if (searchInput.value.trim() && resultsList && resultsList.children.length > 0) {
            resultsList.hidden = false;
        }
    });
}

if (searchBySelect) {
    searchBySelect.addEventListener('change', () => {
        if (searchInput && searchInput.value.trim()) {
            runDrugSearch();
        }
    });
}

if (clearDrugBtn) {
    clearDrugBtn.addEventListener('click', () => {
        selectedDrug = null;
        selectedDrugPrices = {};

        if (selectedDrugText) selectedDrugText.textContent = '';
        if (selectedDrugDiv) selectedDrugDiv.hidden = true;

        if (searchInput) {
            searchInput.value = '';
            searchInput.focus();
        }
        if (resultsList) {
            resultsList.innerHTML = '';
            resultsList.hidden = true;
        }
        if (drugQtyInput) {
            drugQtyInput.value = '1';
        }

        refreshPharmacyView();
    });
}

if (drugQtyInput) {
    drugQtyInput.addEventListener('input', () => {
        if (selectedDrug) {
            refreshPharmacyView();
        }
    });

    drugQtyInput.addEventListener('change', () => {
        drugQtyInput.value = String(getSelectedQty());
        if (selectedDrug) {
            refreshPharmacyView();
        }
    });
}

document.addEventListener('click', (event) => {
    if (searchContainer && resultsList && !searchContainer.contains(event.target)) {
        resultsList.hidden = true;
    }
});

const drugWarningEl = document.getElementById('drugWarning');

if (drugWarningEl) {
    drugWarningEl.textContent = '';
    drugWarningEl.hidden = true;
}

initPharmacyMap();