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
async function initPharmacyMap() {
    const mapEl = document.getElementById('pharmacyMap');
    const dataEl = document.getElementById('pharmaciesData');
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

    let pinnedMarker = null;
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

    function showPopup(marker, pharmacy, pin) {
        cancelHide();
        if (pin) {
            pinnedMarker = marker;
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
        infoWindow.close();
    });

    const list = pharmacies.length > 0
        ? pharmacies
        : [{ name: 'Pharmacy', address: '', lat: 43.59536, lng: -79.7856 }];

    list.forEach((p) => {
        const pinEl = createPinElement(p.fee);

        const marker = new AdvancedMarkerElement({
            map: innerMap,
            position: { lat: Number(p.lat), lng: Number(p.lng) },
            content: pinEl,
            gmpClickable: true
        });

        pinEl.addEventListener('pointerenter', () => {
            if (pinnedMarker && pinnedMarker !== marker) return;
            showPopup(marker, p, false);
        });
        pinEl.addEventListener('pointerleave', scheduleHide);

        marker.addEventListener('gmp-click', () => {
            if (pinnedMarker === marker) {
                pinnedMarker = null;
                infoWindow.close();
            } else {
                showPopup(marker, p, true);
            }
        });
    });
}

initPharmacyMap();