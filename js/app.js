const galleryTrack = document.querySelector(".gallery-track");
const previousButton = document.querySelector(".previous");
const nextButton = document.querySelector(".next");
const heroTrack = document.querySelector(".hero-track");
const categoryBar = document.querySelector(".category-bar");
const categoryNav = document.querySelector(".category-nav");
const initialLoader = document.querySelector("#initial-loader");
const initialLoaderMessage = document.querySelector("#initial-loader-message");
const initialLoaderRetry = document.querySelector("#initial-loader-retry");
const backgroundLayers = document.querySelectorAll(".photo-backdrop-layer");
const gallerySection = document.querySelector(".gallery-section");
const categoryTitle = document.querySelector(".category-title");
const heroCategoryTitle = document.querySelector("#hero-category-title");
const heroCategoryLogo = document.querySelector("#hero-category-logo");
const collectionTools = document.querySelector("#collection-tools");
const categoryButtons = document.querySelectorAll(".category-button");
const MOST_LIKED_CATEGORY_KEY = "__most-liked";
let categories = {
	freestyle: {
		name: "Freestyle",
		folder: "Freestyle",
		photos: []
	},
	viajes: {
		name: "Viajes",
		folder: "Viajes",
		photos: []
	},
};
const supabaseClient = window.supabase && window.SUPABASE_URL && window.SUPABASE_ANON_KEY
	? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY)
	: null;
let currentPhoto = 0;
let currentBackgroundPhoto = 0;
let activeBackgroundLayer = 0;
let currentHeroSlide = 0;
let currentCategory = "freestyle";
let heroGroups = [];
let photoCards = [];
let cloudPhotos = [];
let categoryRenderVersion = 0;
let photoOrderingAvailable = true;
let categoryOrderingAvailable = true;
let cameraMetadataAvailable = true;
let categoryPresentationAvailable = true;
let defaultCategorySettings = null;
let defaultCategorySettingsAvailable = false;
let defaultCategoryRotationTimeout = null;
let heroPortraitLimit = window.matchMedia("(max-width: 700px)").matches ? 2 : 3;
const imageDimensionsCache = new Map();
const photoPaletteCache = new Map();
let photoPaletteRequest = 0;
const pendingPhotoOrders = new Map();
let draggedPhotoId = null;
let pendingCategoryOrder = null;
let draggedCategoryKey = null;
const adminPanel = document.querySelector("#admin-panel");
const adminStatus = document.querySelector("#admin-status");
const loginForm = document.querySelector("#login-form");
const adminDashboard = document.querySelector("#admin-dashboard");
const statisticsRefresh = document.querySelector("#statistics-refresh");
const statisticsLikes = document.querySelector("#statistics-likes");
const statisticsPhotos = document.querySelector("#statistics-photos");
const statisticsCategories = document.querySelector("#statistics-categories");
const statisticsTopPhotos = document.querySelector("#statistics-top-photos");
const statisticsStatus = document.querySelector("#statistics-status");
const uploadForm = document.querySelector("#upload-form");
const convertExistingPhotosButton = document.querySelector("#convert-existing-photos");
const editForm = document.querySelector("#edit-form");
const editCategorySelect = document.querySelector("#edit-category");
const mergeSourceSelect = document.querySelector("#merge-source-category");
const mergeTargetSelect = document.querySelector("#merge-target-category");
const mergeCategoryButton = document.querySelector("#merge-category-button");
const presentationCategorySelect = document.querySelector("#presentation-category");
const presentationTitleInput = document.querySelector("#presentation-title");
const presentationLogoFile = document.querySelector("#presentation-logo-file");
const presentationLogoPreviewImage = document.querySelector("#presentation-logo-preview-image");
const presentationLogoPreviewMessage = document.querySelector("#presentation-logo-preview-message");
const removePresentationLogoButton = document.querySelector("#remove-presentation-logo");
const savePresentationButton = document.querySelector("#save-presentation");
const presentationSchemaWarning = document.querySelector("#presentation-schema-warning");
const defaultCategorySelect = document.querySelector("#default-category");
const rotateDefaultCategoryToggle = document.querySelector("#rotate-default-category");
const saveDefaultCategoryButton = document.querySelector("#save-default-category");
const defaultCategoryRotationHelp = document.querySelector("#default-category-rotation-help");
const defaultCategorySchemaWarning = document.querySelector("#default-category-schema-warning");
const defaultCategoryStatus = document.querySelector("#default-category-status");
const photoManager = document.querySelector("#photo-manager");
const uploadFiles = document.querySelector("#upload-files");
const selectedFiles = document.querySelector("#selected-files");
let selectedObjectUrls = [];
let selectedFileDetails = new Map();
let selectedFilePage = 0;
const selectedFilePageSize = 20;
let presentationLogoPreviewUrl = "";
let removeCurrentPresentationLogo = false;
const lightbox = document.querySelector("#lightbox");
const lightboxImage = document.querySelector("#lightbox-image");
const lightboxCaption = document.querySelector("#lightbox-caption");
let lightboxIndex = 0;
const adminToggle = document.querySelector("#admin-toggle");
const adminCloseButton = document.querySelector("#admin-close");
const adminLogoutButton = document.querySelector("#logout-button");
const adminTabButtons = document.querySelectorAll(".admin-tab");
const adminViews = document.querySelectorAll("[data-admin-view]");
const webpMaxDimension = 2560;
const webpQuality = 0.82;

function storageImageUrl(storagePath) {
	if (!storagePath || !supabaseClient) return storagePath;
	const { data } = supabaseClient.storage.from("gallery").getPublicUrl(storagePath);
	return data.publicUrl;
}

async function convertImageToWebP(file) {
	let image;
	let objectUrl;
	try {
		if (typeof createImageBitmap === "function") {
			image = await createImageBitmap(file);
		} else {
			objectUrl = URL.createObjectURL(file);
			image = await new Promise((resolve, reject) => {
				const source = new Image();
				source.onload = () => resolve(source);
				source.onerror = () => reject(new Error("El navegador no pudo leer el archivo."));
				source.src = objectUrl;
			});
		}

		const imageWidth = image.width || image.naturalWidth;
		const imageHeight = image.height || image.naturalHeight;
		if (!imageWidth || !imageHeight) {
			throw new Error("No se pudieron leer las dimensiones de la imagen.");
		}
		const scale = Math.min(1, webpMaxDimension / Math.max(imageWidth, imageHeight));
		if (file.type.toLowerCase() === "image/webp" && scale === 1) return file;

		const canvas = document.createElement("canvas");
		canvas.width = Math.max(1, Math.round(imageWidth * scale));
		canvas.height = Math.max(1, Math.round(imageHeight * scale));
		const context = canvas.getContext("2d");
		if (!context) {
			throw new Error("No se pudo preparar la imagen para convertirla.");
		}
		context.drawImage(image, 0, 0, canvas.width, canvas.height);

		const webpBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", webpQuality));
		if (!webpBlob || webpBlob.type !== "image/webp") {
			throw new Error("Este navegador no pudo codificar imágenes WebP.");
		}

		const baseName = file.name.replace(/\.[^.]+$/, "") || "foto";
		return new File([webpBlob], `${baseName}.webp`, {
			type: "image/webp",
			lastModified: file.lastModified
		});
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		throw new Error(`No se pudo convertir "${file.name}" a WebP: ${reason}`);
	} finally {
		if (image && typeof image.close === "function") image.close();
		if (objectUrl) URL.revokeObjectURL(objectUrl);
	}
}

if ("IntersectionObserver" in window && gallerySection) {
	const galleryRevealObserver = new IntersectionObserver(([entry]) => {
		if (!entry.isIntersecting) return;
		document.querySelector(".photo-backdrop")?.classList.add("gradient-visible");
		galleryRevealObserver.disconnect();
	}, { threshold: 0.1 });
	galleryRevealObserver.observe(gallerySection);
} else {
	document.querySelector(".photo-backdrop")?.classList.add("gradient-visible");
}

function categoryKeyFromName(name) {
	return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function updateCategoryNavOverflow() {
	const maxScrollLeft = categoryNav.scrollWidth - categoryNav.clientWidth;
	categoryBar.classList.toggle("has-left-overflow", categoryNav.scrollLeft > 1);
	categoryBar.classList.toggle("has-right-overflow", maxScrollLeft - categoryNav.scrollLeft > 1);
}

function setAdminView(viewName) {
	adminTabButtons.forEach((button) => {
		const isActive = button.dataset.adminTab === viewName;
		button.classList.toggle("active", isActive);
		button.setAttribute("aria-selected", String(isActive));
		button.tabIndex = isActive ? 0 : -1;
	});
	adminViews.forEach((view) => {
		view.classList.toggle("hidden", view.dataset.adminView !== viewName);
	});
}

function closeAdminPanel() {
	adminPanel.classList.remove("open");
	adminPanel.setAttribute("aria-hidden", "true");
	document.body.classList.remove("admin-open");
	adminToggle.focus();
}

categoryNav.addEventListener("scroll", updateCategoryNavOverflow, { passive: true });
window.addEventListener("resize", updateCategoryNavOverflow);
requestAnimationFrame(updateCategoryNavOverflow);

function photoAccentFromUrl(imageUrl) {
	if (!photoPaletteCache.has(imageUrl)) {
		const palettePromise = new Promise((resolve, reject) => {
			const image = new Image();
			image.crossOrigin = "anonymous";
			image.onload = () => {
				try {
					const canvas = document.createElement("canvas");
					canvas.width = 24;
					canvas.height = 24;
					const context = canvas.getContext("2d", { willReadFrequently: true });
					if (!context) throw new Error("No se pudo crear el contexto para analizar el color de la foto.");
					context.drawImage(image, 0, 0, canvas.width, canvas.height);
					const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
					const buckets = new Map();
					for (let index = 0; index < pixels.length; index += 16) {
						if (pixels[index + 3] < 200) continue;
						const red = pixels[index];
						const green = pixels[index + 1];
						const blue = pixels[index + 2];
						const max = Math.max(red, green, blue);
						const min = Math.min(red, green, blue);
						const saturation = max ? (max - min) / max : 0;
						const brightness = max / 255;
						if (saturation < 0.12 || brightness < 0.16 || brightness > 0.94) continue;
						const key = [red >> 4, green >> 4, blue >> 4].join(":");
						const bucket = buckets.get(key) || { red: 0, green: 0, blue: 0, weight: 0 };
						const weight = saturation * Math.min(brightness / 0.35, 1);
						bucket.red += red * weight;
						bucket.green += green * weight;
						bucket.blue += blue * weight;
						bucket.weight += weight;
						buckets.set(key, bucket);
					}
					const strongestBucket = [...buckets.values()].sort((left, right) => right.weight - left.weight)[0];
					if (!strongestBucket) {
						resolve(null);
						return;
					}
					const soften = (value) => Math.round(value * 0.72 + 155 * 0.28);
					resolve([
						soften(strongestBucket.red / strongestBucket.weight),
						soften(strongestBucket.green / strongestBucket.weight),
						soften(strongestBucket.blue / strongestBucket.weight)
					]);
				} catch (error) {
					reject(error);
				}
			};
			image.onerror = () => reject(new Error(`No se pudo cargar la foto para analizar sus colores: ${imageUrl}`));
			image.src = imageUrl;
		});
		photoPaletteCache.set(imageUrl, palettePromise);
	}
	return photoPaletteCache.get(imageUrl);
}

async function applyPhotoPalette(imageUrl) {
	const request = ++photoPaletteRequest;
	try {
		const accent = await photoAccentFromUrl(imageUrl);
		if (request !== photoPaletteRequest) return;
		if (!accent) {
			document.documentElement.style.removeProperty("--photo-accent");
			document.documentElement.style.removeProperty("--photo-accent-soft");
			return;
		}
		document.documentElement.style.setProperty("--photo-accent", `rgb(${accent.join(" ")})`);
		document.documentElement.style.setProperty("--photo-accent-soft", `rgb(${accent.join(" ")} / 18%)`);
	} catch (error) {
		if (request === photoPaletteRequest) {
			document.documentElement.style.removeProperty("--photo-accent");
			document.documentElement.style.removeProperty("--photo-accent-soft");
		}
		console.warn("No se pudo adaptar el color de la página a la foto.", error);
	}
}

async function readCameraModel(file) {
	if (!/\.jpe?g$/i.test(file.name) && file.type !== "image/jpeg") {
		return { model: "", status: "EXIF disponible solo para archivos JPEG." };
	}

	try {
		const buffer = await file.slice(0, 2 * 1024 * 1024).arrayBuffer();
		const view = new DataView(buffer);
		if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
			return { model: "", status: "No se encontró información EXIF." };
		}

		for (let offset = 2; offset + 4 <= view.byteLength;) {
			if (view.getUint8(offset) !== 0xff) break;
			while (offset < view.byteLength && view.getUint8(offset) === 0xff) offset += 1;
			const marker = view.getUint8(offset);
			offset += 1;
			if (marker === 0xda || marker === 0xd9) break;
			if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
			if (offset + 2 > view.byteLength) break;

			const segmentLength = view.getUint16(offset, false);
			if (segmentLength < 2 || offset + segmentLength > view.byteLength) break;
			const segmentStart = offset + 2;
			const segmentEnd = offset + segmentLength;
			offset = segmentEnd;
			if (marker !== 0xe1 || segmentStart + 14 > segmentEnd) continue;

			const isExif = view.getUint8(segmentStart) === 0x45
				&& view.getUint8(segmentStart + 1) === 0x78
				&& view.getUint8(segmentStart + 2) === 0x69
				&& view.getUint8(segmentStart + 3) === 0x66
				&& view.getUint16(segmentStart + 4, false) === 0;
			if (!isExif) continue;

			const tiffStart = segmentStart + 6;
			const byteOrder = view.getUint16(tiffStart, false);
			if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) continue;
			const littleEndian = byteOrder === 0x4949;
			if (view.getUint16(tiffStart + 2, littleEndian) !== 42) continue;
			const directoryStart = tiffStart + view.getUint32(tiffStart + 4, littleEndian);
			if (directoryStart + 2 > segmentEnd) continue;

			const entryCount = view.getUint16(directoryStart, littleEndian);
			let make = "";
			let model = "";
			for (let index = 0; index < entryCount; index += 1) {
				const entryStart = directoryStart + 2 + index * 12;
				if (entryStart + 12 > segmentEnd) break;
				const tag = view.getUint16(entryStart, littleEndian);
				if ((tag !== 0x010f && tag !== 0x0110) || view.getUint16(entryStart + 2, littleEndian) !== 2) continue;
				const valueCount = view.getUint32(entryStart + 4, littleEndian);
				const valueStart = valueCount <= 4
					? entryStart + 8
					: tiffStart + view.getUint32(entryStart + 8, littleEndian);
				if (!valueCount || valueStart + valueCount > segmentEnd) continue;
				let value = "";
				for (let character = 0; character < valueCount; character += 1) {
					const code = view.getUint8(valueStart + character);
					if (code === 0) break;
					value += String.fromCharCode(code);
				}
				if (tag === 0x010f) make = value.trim();
				if (tag === 0x0110) model = value.trim();
			}

			const cameraModel = make && model
				? (model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`)
				: make || model;
			if (cameraModel) return { model: cameraModel, status: "Modelo detectado desde EXIF." };
		}
		return { model: "", status: "El archivo no contiene marca y modelo en sus datos EXIF." };
	} catch {
		return { model: "", status: "No se pudieron leer los datos EXIF de este archivo." };
	}
}

function readSelectedCameraModel(file, index, details) {
	if (details.cameraModelPromise) return details.cameraModelPromise;
	details.cameraModelPromise = readCameraModel(file).then((result) => {
		if (selectedFileDetails.get(index) !== details || uploadFiles.files[index] !== file) return;
		details.cameraExifStatus = result.status;
		if (!details.cameraModelEdited) details.cameraModel = result.model;
		const cameraInput = selectedFiles.querySelector(`.selected-file-camera[data-file-index="${index}"]`);
		const status = selectedFiles.querySelector(`.camera-exif-status[data-file-index="${index}"]`);
		const sourceName = selectedFiles.querySelector(`.selected-file-source[data-file-index="${index}"]`);
		if (cameraInput && !details.cameraModelEdited) cameraInput.value = details.cameraModel;
		if (sourceName && !details.cameraModelEdited) sourceName.textContent = details.cameraModel || file.name;
		if (status) status.textContent = details.cameraExifStatus;
	});
	return details.cameraModelPromise;
}

function renderSelectedFiles() {
	selectedObjectUrls.forEach((url) => URL.revokeObjectURL(url));
	selectedObjectUrls = [];
	const files = [...uploadFiles.files];
	const pageCount = Math.ceil(files.length / selectedFilePageSize);
	selectedFilePage = Math.min(selectedFilePage, Math.max(0, pageCount - 1));
	const start = selectedFilePage * selectedFilePageSize;
	const visibleFiles = files.slice(start, start + selectedFilePageSize);
	const rows = visibleFiles.map((file, visibleIndex) => {
		const index = start + visibleIndex;
		const objectUrl = URL.createObjectURL(file);
		selectedObjectUrls.push(objectUrl);
		const details = selectedFileDetails.get(index) || {
			displayName: file.name,
			instagram: "",
			cameraModel: "",
			cameraExifStatus: "Leyendo EXIF..."
		};
		selectedFileDetails.set(index, details);
		return `
		<div class="selected-file-row">
			<img src="${objectUrl}" alt="" loading="lazy" decoding="async">
			<div class="selected-file-fields">
				<strong class="selected-file-source" data-file-index="${index}" title="${escapeHtml(file.name)}">${escapeHtml(details.cameraModel || file.name)}</strong>
				<input data-file-index="${index}" class="selected-file-name" type="text" value="${escapeHtml(details.displayName)}" placeholder="Nombre de la foto">
				<input data-file-index="${index}" class="selected-file-camera" type="text" value="${escapeHtml(details.cameraModel)}" placeholder="Cámara o celular (EXIF)">
				<small class="camera-exif-status" data-file-index="${index}">${escapeHtml(details.cameraExifStatus)}</small>
				<input data-file-index="${index}" class="selected-file-instagram" type="text" value="${escapeHtml(details.instagram)}" placeholder="Instagram del modelo, opcional">
			</div>
		</div>`;
	}).join("");
	const pageControls = pageCount > 1 ? `
		<div class="selected-files-pagination">
			<span>Fotos ${start + 1}–${Math.min(start + selectedFilePageSize, files.length)} de ${files.length}</span>
			<button type="button" class="selected-files-page" data-step="-1" ${selectedFilePage === 0 ? "disabled" : ""}>Anterior</button>
			<button type="button" class="selected-files-page" data-step="1" ${selectedFilePage === pageCount - 1 ? "disabled" : ""}>Siguiente</button>
		</div>` : files.length ? `<div class="selected-files-count">${files.length} foto(s) seleccionada(s)</div>` : "";
	selectedFiles.innerHTML = rows + pageControls;
	selectedFiles.querySelectorAll(".selected-file-name, .selected-file-camera, .selected-file-instagram").forEach((input) => {
		input.addEventListener("input", () => {
			const index = Number(input.dataset.fileIndex);
			const details = selectedFileDetails.get(index);
			if (input.classList.contains("selected-file-name")) details.displayName = input.value;
			else if (input.classList.contains("selected-file-camera")) {
				details.cameraModel = input.value;
				details.cameraModelEdited = true;
				const sourceName = selectedFiles.querySelector(`.selected-file-source[data-file-index="${index}"]`);
				if (sourceName) sourceName.textContent = input.value.trim() || uploadFiles.files[index]?.name || "";
			} else details.instagram = input.value;
		});
	});
	visibleFiles.forEach((file, visibleIndex) => {
		const index = start + visibleIndex;
		const details = selectedFileDetails.get(index);
		readSelectedCameraModel(file, index, details);
	});
	selectedFiles.querySelectorAll(".selected-files-page").forEach((button) => {
		button.addEventListener("click", () => {
			selectedFilePage += Number(button.dataset.step);
			renderSelectedFiles();
		});
	});
}

uploadFiles.addEventListener("change", () => {
	selectedFileDetails.clear();
	selectedFilePage = 0;
	renderSelectedFiles();
});

function addCategoryToControls(categoryKey, categoryName) {
	if (!categoryKey) return;
	const displayName = categoryName || categoryKey;
	if (!categories[categoryKey]) categories[categoryKey] = { name: displayName, folder: categoryKey, photos: [] };
	else categories[categoryKey].name = displayName;
	const categoryNav = document.querySelector(".category-nav");
	let categoryButton = categoryNav.querySelector(`.category-button[data-category="${CSS.escape(categoryKey)}"]`);
	if (!categoryButton) {
		categoryButton = document.createElement("button");
		categoryButton.className = "category-button";
		categoryButton.type = "button";
		categoryButton.dataset.category = categoryKey;
		categoryButton.addEventListener("click", () => renderCategory(categoryKey));
		const mostLikedButton = categoryNav.querySelector(`[data-category="${MOST_LIKED_CATEGORY_KEY}"]`);
		categoryNav.insertBefore(categoryButton, mostLikedButton);
		requestAnimationFrame(updateCategoryNavOverflow);
	}
	categoryButton.textContent = displayName;
	["#upload-category", "#edit-category"].forEach((selector) => {
		const categorySelect = document.querySelector(selector);
		let categoryOption = [...categorySelect.options].find((option) => option.value === categoryKey);
		if (!categoryOption) {
			categoryOption = document.createElement("option");
			categoryOption.value = categoryKey;
			categoryOption.dataset.category = categoryKey;
			categorySelect.appendChild(categoryOption);
		}
		categoryOption.textContent = displayName;
	});
}

function renderMergeCategoryOptions() {
	const selectedSource = mergeSourceSelect.value;
	const selectedTarget = mergeTargetSelect.value;
	const categoryNames = new Map();
	cloudPhotos.forEach((photo) => {
		if (!categoryNames.has(photo.category)) {
			categoryNames.set(photo.category, photo.category_name || photo.category);
		}
	});

	const sourceOptions = [...categoryNames].map(([category, name]) => new Option(name, category));
	mergeSourceSelect.replaceChildren(
		new Option(sourceOptions.length ? "Seleccioná la temática que se mueve" : "No hay temáticas para unificar", ""),
		...sourceOptions
	);
	mergeSourceSelect.value = categoryNames.has(selectedSource) ? selectedSource : "";
	mergeSourceSelect.disabled = !sourceOptions.length;

	const targetOptions = [...categoryNames]
		.filter(([category]) => category !== mergeSourceSelect.value)
		.map(([category, name]) => new Option(name, category));
	mergeTargetSelect.replaceChildren(
		new Option(targetOptions.length ? "Seleccioná la temática que se conserva" : "Elegí otra temática como destino", ""),
		...targetOptions
	);
	mergeTargetSelect.value = categoryNames.has(selectedTarget) && selectedTarget !== mergeSourceSelect.value
		? selectedTarget
		: "";
	mergeTargetSelect.disabled = !targetOptions.length;
	mergeCategoryButton.disabled = !mergeSourceSelect.value
		|| !mergeTargetSelect.value
		|| mergeSourceSelect.value === mergeTargetSelect.value;
}

function releasePresentationLogoPreview() {
	if (presentationLogoPreviewUrl) URL.revokeObjectURL(presentationLogoPreviewUrl);
	presentationLogoPreviewUrl = "";
	presentationLogoPreviewImage.removeAttribute("src");
	presentationLogoPreviewImage.hidden = true;
	presentationLogoPreviewMessage.hidden = false;
}

function renderCategoryPresentationForm() {
	const selectedCategory = presentationCategorySelect.value;
	const categoryNames = new Map();
	cloudPhotos.forEach((photo) => {
		if (!categoryNames.has(photo.category)) categoryNames.set(photo.category, photo.category_name || photo.category);
	});

	const options = [...categoryNames].map(([category, name]) => new Option(name, category));
	presentationCategorySelect.replaceChildren(
		new Option(options.length ? "Seleccioná una temática" : "No hay temáticas disponibles", ""),
		...options
	);
	const nextCategory = categoryNames.has(selectedCategory) ? selectedCategory : options[0]?.value || "";
	presentationCategorySelect.value = nextCategory;

	const categoryPhoto = cloudPhotos.find((photo) => photo.category === nextCategory);
	const categoryName = categoryPhoto?.category_name || nextCategory;
	presentationTitleInput.value = categoryPhoto?.category_title || "";
	presentationTitleInput.placeholder = categoryName
		? `Vacío = usar "${categoryName}"`
		: "Título de la temática";
	presentationLogoFile.value = "";
	removeCurrentPresentationLogo = false;
	releasePresentationLogoPreview();

	if (categoryPhoto?.category_logo_path) {
		presentationLogoPreviewImage.src = storageImageUrl(categoryPhoto.category_logo_path);
		presentationLogoPreviewImage.alt = `Logo actual de ${categoryName}`;
		presentationLogoPreviewImage.hidden = false;
		presentationLogoPreviewMessage.hidden = true;
		removePresentationLogoButton.hidden = false;
	} else {
		presentationLogoPreviewMessage.textContent = "No hay logo; se mostrará el título.";
		removePresentationLogoButton.hidden = true;
	}

	const disabled = !nextCategory || !categoryPresentationAvailable;
	presentationCategorySelect.disabled = !options.length;
	presentationTitleInput.disabled = disabled;
	presentationLogoFile.disabled = disabled;
	savePresentationButton.disabled = disabled;
	presentationSchemaWarning.hidden = categoryPresentationAvailable;
}

function renderDefaultCategoryRotationHelp() {
	const categoryCount = new Set(cloudPhotos.map((photo) => photo.category)).size;
	if (rotateDefaultCategoryToggle.checked) {
		defaultCategoryRotationHelp.textContent = categoryCount > 1
			? "La temática elegida se mostrará durante las primeras 24 horas. Después cambiará aleatoriamente cada 24 horas, igual para todos los visitantes."
			: "Agregá al menos dos temáticas para activar la rotación.";
		return;
	}
	defaultCategoryRotationHelp.textContent = "La temática elegida quedará fija para todos los visitantes hasta que la cambies.";
}

function renderDefaultCategoryForm() {
	const selectedCategory = defaultCategorySelect.value;
	const categoryNames = new Map();
	cloudPhotos.forEach((photo) => {
		if (!categoryNames.has(photo.category)) categoryNames.set(photo.category, photo.category_name || photo.category);
	});

	const options = [...categoryNames].map(([category, name]) => new Option(name, category));
	defaultCategorySelect.replaceChildren(
		new Option(options.length ? "Seleccioná la temática inicial" : "No hay temáticas disponibles", ""),
		...options
	);
	const nextCategory = categoryNames.has(selectedCategory)
		? selectedCategory
		: categoryNames.has(defaultCategorySettings?.default_category)
			? defaultCategorySettings.default_category
			: options[0]?.value || "";
	defaultCategorySelect.value = nextCategory;

	const settingsUnavailable = !defaultCategorySettingsAvailable;
	defaultCategorySelect.disabled = settingsUnavailable || !options.length;
	rotateDefaultCategoryToggle.disabled = settingsUnavailable || categoryNames.size < 2;
	saveDefaultCategoryButton.disabled = settingsUnavailable || !nextCategory;
	defaultCategorySchemaWarning.hidden = defaultCategorySettingsAvailable;
	renderDefaultCategoryRotationHelp();
}

async function loadDefaultCategorySettings() {
	if (!supabaseClient) {
		defaultCategorySettings = null;
		defaultCategorySettingsAvailable = false;
		renderDefaultCategoryForm();
		return false;
	}

	const { data, error } = await supabaseClient
		.from("gallery_settings")
		.select("default_category, rotate_every_24_hours, rotation_started_at")
		.eq("id", 1)
		.maybeSingle();
	if (error || !data) {
		defaultCategorySettings = null;
		defaultCategorySettingsAvailable = false;
		defaultCategorySchemaWarning.textContent = error
			? "Ejecutá el supabase-setup.sql actualizado en Supabase antes de configurar la temática inicial."
			: "No se encontró la configuración inicial. Volvé a ejecutar el supabase-setup.sql actualizado en Supabase.";
		console.warn("No se pudo cargar la configuración de la temática inicial.", error || new Error("Falta la fila de configuración."));
		renderDefaultCategoryForm();
		return false;
	}

	defaultCategorySettings = data;
	defaultCategorySettingsAvailable = true;
	defaultCategorySelect.value = data.default_category;
	rotateDefaultCategoryToggle.checked = data.rotate_every_24_hours;
	defaultCategoryStatus.textContent = "";
	renderDefaultCategoryForm();
	scheduleDefaultCategoryRotation();
	return true;
}

async function getActiveDefaultCategory(fallbackCategory) {
	if (!supabaseClient) return fallbackCategory;
	const { data, error } = await supabaseClient.rpc("get_active_default_category");
	if (error) {
		console.warn("No se pudo resolver la temática predeterminada; se usará la primera disponible.", error);
		return fallbackCategory;
	}
	return typeof data === "string" && categories[data] ? data : fallbackCategory;
}

function scheduleDefaultCategoryRotation() {
	if (defaultCategoryRotationTimeout !== null) {
		clearTimeout(defaultCategoryRotationTimeout);
		defaultCategoryRotationTimeout = null;
	}
	if (!defaultCategorySettingsAvailable || !defaultCategorySettings?.rotate_every_24_hours) return;
	if (new Set(cloudPhotos.map((photo) => photo.category)).size < 2) return;

	const rotationStartedAt = Date.parse(defaultCategorySettings.rotation_started_at);
	if (!Number.isFinite(rotationStartedAt)) {
		console.warn("No se pudo programar la rotación: la fecha de inicio guardada no es válida.");
		return;
	}
	const dayMilliseconds = 24 * 60 * 60 * 1000;
	const elapsed = Math.max(0, Date.now() - rotationStartedAt);
	const delay = dayMilliseconds - (elapsed % dayMilliseconds) + 1000;
	defaultCategoryRotationTimeout = setTimeout(async () => {
		if (!await loadDefaultCategorySettings() || !defaultCategorySettings?.rotate_every_24_hours) return;
		const fallbackCategory = defaultCategorySelect.value || currentCategory;
		const activeCategory = await getActiveDefaultCategory(fallbackCategory);
		if (categories[activeCategory] && activeCategory !== currentCategory) {
			await renderCategory(activeCategory);
		}
	}, delay);
}

async function saveDefaultCategorySettings() {
	const category = defaultCategorySelect.value;
	if (!supabaseClient || !defaultCategorySettingsAvailable || !category) {
		defaultCategoryStatus.textContent = "Elegí una temática y comprobá que la configuración de Supabase esté disponible.";
		return;
	}
	if (!cloudPhotos.some((photo) => photo.category === category)) {
		defaultCategoryStatus.textContent = "La temática seleccionada ya no está disponible.";
		return;
	}

	saveDefaultCategoryButton.disabled = true;
	defaultCategoryStatus.textContent = "Guardando configuración...";
	try {
		const { error } = await supabaseClient.rpc("save_gallery_default_settings", {
			p_default_category: category,
			p_rotate_every_24_hours: rotateDefaultCategoryToggle.checked
		});
		if (error) throw error;

		if (!await loadDefaultCategorySettings()) {
			defaultCategoryStatus.textContent = "Se guardó la configuración, pero no se pudo volver a cargar. Recargá la página para verificarla.";
			return;
		}
		const activeCategory = await getActiveDefaultCategory(category);
		if (categories[activeCategory] && activeCategory !== currentCategory) {
			await renderCategory(activeCategory);
		}
		defaultCategoryStatus.textContent = rotateDefaultCategoryToggle.checked
			? "Configuración guardada. La temática inicial cambiará aleatoriamente cada 24 horas."
			: "Configuración guardada. La temática elegida quedará fija.";
	} catch (error) {
		defaultCategoryStatus.textContent = `No se pudo guardar la configuración: ${error instanceof Error ? error.message : String(error)}`;
	} finally {
		saveDefaultCategoryButton.disabled = !defaultCategorySettingsAvailable || !defaultCategorySelect.value;
	}
}

async function loadCloudPhotos() {
	if (!supabaseClient) return;

	let { data, error } = await supabaseClient
		.from("photos")
		.select("id, category, category_name, category_title, category_logo_path, display_name, camera_model, instagram_url, file_name, storage_path, likes_count, sort_order, category_order")
		.order("category_order", { ascending: true })
		.order("category", { ascending: true })
		.order("sort_order", { ascending: true })
		.order("created_at", { ascending: true });
	categoryPresentationAvailable = !error;
	cameraMetadataAvailable = !error;
	photoOrderingAvailable = !error;
	categoryOrderingAvailable = !error;
	if (error) {
		const fallback = await supabaseClient
			.from("photos")
			.select("id, category, category_name, display_name, camera_model, instagram_url, file_name, storage_path, sort_order, category_order")
			.order("category_order", { ascending: true })
			.order("category", { ascending: true })
			.order("sort_order", { ascending: true })
			.order("created_at", { ascending: true });
		if (!fallback.error) {
			data = fallback.data;
			categoryPresentationAvailable = false;
			cameraMetadataAvailable = true;
			photoOrderingAvailable = true;
			categoryOrderingAvailable = true;
		} else {
			const photoOrderFallback = await supabaseClient
				.from("photos")
				.select("id, category, category_name, display_name, camera_model, instagram_url, file_name, storage_path, sort_order")
				.order("category", { ascending: true })
				.order("sort_order", { ascending: true })
				.order("created_at", { ascending: true });
			if (!photoOrderFallback.error) {
				data = photoOrderFallback.data;
				categoryPresentationAvailable = false;
				cameraMetadataAvailable = true;
				photoOrderingAvailable = true;
				categoryOrderingAvailable = false;
			} else {
				const minimal = await supabaseClient
					.from("photos")
					.select("id, category, file_name, storage_path")
					.order("created_at", { ascending: true });
				if (minimal.error) throw minimal.error;
				data = minimal.data;
				categoryPresentationAvailable = false;
				cameraMetadataAvailable = false;
				photoOrderingAvailable = false;
				categoryOrderingAvailable = false;
			}
		}
	}
	if (!data) return;
	cloudPhotos = data;
	renderMergeCategoryOptions();
	renderCategoryPresentationForm();
	renderDefaultCategoryForm();
	renderPhotoManager();
	if (!data.length) {
		refreshMostLikedCategory();
		return;
	}

	const cloudCategories = {};
	const orderedCategoryKeys = [];
	data.forEach((photo) => {
		addCategoryToControls(photo.category, photo.category_name || photo.category);
		if (!cloudCategories[photo.category]) {
			orderedCategoryKeys.push(photo.category);
			const fallback = categories[photo.category] || { name: photo.category_name || photo.category, folder: photo.category, photos: [] };
			cloudCategories[photo.category] = {
				...fallback,
				categoryTitle: photo.category_title || "",
				categoryLogoPath: photo.category_logo_path || "",
				categoryLogoUrl: photo.category_logo_path ? storageImageUrl(photo.category_logo_path) : "",
				categoryOrder: photo.category_order ?? orderedCategoryKeys.length - 1,
				photos: [...fallback.photos],
				cloudUrls: { ...(fallback.cloudUrls || {}) },
				displayNames: { ...(fallback.displayNames || {}) },
				cameraModels: { ...(fallback.cameraModels || {}) },
				cloudIds: { ...(fallback.cloudIds || {}) },
				likes: { ...(fallback.likes || {}) },
				instagram: { ...(fallback.instagram || {}) }
			};
		}
		const publicFileUrl = storageImageUrl(photo.storage_path);
		if (!cloudCategories[photo.category].photos.includes(photo.file_name)) cloudCategories[photo.category].photos.push(photo.file_name);
		cloudCategories[photo.category].cloudUrls[photo.file_name] = publicFileUrl;
		cloudCategories[photo.category].displayNames = cloudCategories[photo.category].displayNames || {};
		cloudCategories[photo.category].displayNames[photo.file_name] = photo.display_name || photo.file_name;
		cloudCategories[photo.category].cameraModels = cloudCategories[photo.category].cameraModels || {};
		cloudCategories[photo.category].cameraModels[photo.file_name] = photo.camera_model || "";
		cloudCategories[photo.category].cloudIds = cloudCategories[photo.category].cloudIds || {};
		cloudCategories[photo.category].cloudIds[photo.file_name] = photo.id;
		cloudCategories[photo.category].likes = cloudCategories[photo.category].likes || {};
		cloudCategories[photo.category].likes[photo.file_name] = photo.likes_count || 0;
		cloudCategories[photo.category].instagram = cloudCategories[photo.category].instagram || {};
		cloudCategories[photo.category].instagram[photo.file_name] = photo.instagram_url || "";
	});
	categories = { ...categories, ...cloudCategories };
	applyCategoryOrder(orderedCategoryKeys);
	refreshMostLikedCategory();
	renderDefaultCategoryForm();
	scheduleDefaultCategoryRotation();
}

async function mergeCategories() {
	const sourceCategory = mergeSourceSelect.value;
	const targetCategory = mergeTargetSelect.value;
	const sourcePhotos = cloudPhotos.filter((photo) => photo.category === sourceCategory);
	const targetPhotos = cloudPhotos.filter((photo) => photo.category === targetCategory);
	if (!sourceCategory || !targetCategory || sourceCategory === targetCategory || !sourcePhotos.length || !targetPhotos.length) return;
	const sourceName = sourcePhotos[0].category_name || sourceCategory;
	const targetName = targetPhotos[0].category_name || targetCategory;
	const sourceLogoPath = sourcePhotos[0].category_logo_path || "";
	const targetLogoPath = targetPhotos[0].category_logo_path || "";
	const confirmation = `¿Mover ${sourcePhotos.length} foto(s) de "${sourceName}" a "${targetName}"? Se conservarán las imágenes y metadatos, y las fotos quedarán después de las que ya están en el destino. "${sourceName}" desaparecerá al quedar vacía. Esta acción no se puede deshacer desde el panel.`;
	if (!window.confirm(confirmation)) return;

	mergeCategoryButton.disabled = true;
	mergeSourceSelect.disabled = true;
	mergeTargetSelect.disabled = true;
	adminStatus.textContent = `Moviendo "${sourceName}" a "${targetName}"...`;
	let mergeCompleted = false;
	let galleryRefreshed = false;
	try {
		const { data: mergedCount, error } = await supabaseClient.rpc("merge_photos_between_categories", {
			p_source_category: sourceCategory,
			p_target_category: targetCategory
		});
		if (error) {
			adminStatus.textContent = `No se pudieron unificar las temáticas: ${error.message}. Comprueba que ejecutaste el supabase-setup.sql actualizado en Supabase.`;
			return;
		}

		mergeCompleted = true;
		const logoCleanupWarning = sourceLogoPath && sourceLogoPath !== targetLogoPath
			? await removeUnusedCategoryLogo(sourceLogoPath)
			: "";
		const categoryToRender = currentCategory === sourceCategory ? targetCategory : currentCategory;
		pendingCategoryOrder = null;
		pendingPhotoOrders.delete(sourceCategory);
		try {
			delete categories[sourceCategory];
			[...categoryNav.querySelectorAll(".category-button")]
				.find((button) => button.dataset.category === sourceCategory)
				?.remove();
			["#upload-category", "#edit-category"].forEach((selector) => {
				[...document.querySelector(selector).options]
					.find((option) => option.value === sourceCategory)
					?.remove();
			});
			await loadCloudPhotos();
			galleryRefreshed = true;
			await renderCategory(categoryToRender);
			adminStatus.textContent = `${Number(mergedCount) || sourcePhotos.length} foto(s) de "${sourceName}" unificadas en "${targetName}". No se modificaron los archivos de imagen.${logoCleanupWarning}`;
		} catch (refreshError) {
			if (currentCategory === sourceCategory) await renderCategory(targetCategory);
			adminStatus.textContent = `La unificación se completó, pero no se pudo actualizar la galería: ${refreshError instanceof Error ? refreshError.message : String(refreshError)}. Recargá la página para ver los cambios.`;
		}
	} catch (error) {
		adminStatus.textContent = `No se pudieron unificar las temáticas: ${error instanceof Error ? error.message : String(error)}. Comprueba que ejecutaste el supabase-setup.sql actualizado en Supabase.`;
	} finally {
		if (mergeCompleted && !galleryRefreshed) {
			mergeSourceSelect.replaceChildren(new Option("Recargá la página para ver las temáticas", ""));
			mergeTargetSelect.replaceChildren(new Option("Recargá la página para ver las temáticas", ""));
			mergeSourceSelect.disabled = true;
			mergeTargetSelect.disabled = true;
			mergeCategoryButton.disabled = true;
		} else {
			renderMergeCategoryOptions();
		}
	}
}

async function removeUnusedCategoryLogo(storagePath) {
	if (!storagePath) return "";
	try {
		const { data, error } = await supabaseClient
			.from("photos")
			.select("id")
			.eq("category_logo_path", storagePath)
			.limit(1);
		if (error) return ` No se pudo comprobar si el logo anterior sigue en uso: ${error.message}`;
		if (data.length) return "";
		const { error: removeError } = await supabaseClient.storage.from("gallery").remove([storagePath]);
		return removeError ? ` No se pudo borrar el logo anterior de Storage: ${removeError.message}` : "";
	} catch (error) {
		return ` No se pudo limpiar el logo anterior: ${error instanceof Error ? error.message : String(error)}`;
	}
}

async function saveCategoryPresentation() {
	const category = presentationCategorySelect.value;
	if (!category) {
		adminStatus.textContent = "Seleccioná una temática.";
		return;
	}
	if (!categoryPresentationAvailable) {
		adminStatus.textContent = "Ejecutá primero el supabase-setup.sql actualizado para guardar títulos y logos.";
		return;
	}

	const categoryPhotos = cloudPhotos.filter((photo) => photo.category === category);
	if (!categoryPhotos.length) {
		adminStatus.textContent = "La temática seleccionada ya no está disponible. Actualizá la galería e inténtalo de nuevo.";
		return;
	}
	const categoryName = categoryPhotos[0].category_name || category;
	const previousLogoPath = categoryPhotos[0].category_logo_path || "";
	const logoFile = presentationLogoFile.files[0] || null;
	if (logoFile && !logoFile.type.startsWith("image/")) {
		adminStatus.textContent = "El archivo del logo debe ser una imagen.";
		return;
	}

	savePresentationButton.disabled = true;
	adminStatus.textContent = `Guardando título y logo de "${categoryName}"...`;
	let uploadedLogoPath = "";
	let nextLogoPath = removeCurrentPresentationLogo ? null : previousLogoPath || null;
	try {
		if (logoFile) {
			const extension = logoFile.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || "img";
			const candidatePath = `category-logos/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`;
			const { error: uploadError } = await supabaseClient.storage.from("gallery").upload(candidatePath, logoFile, {
				upsert: false,
				cacheControl: "31536000",
				contentType: logoFile.type
			});
			if (uploadError) throw uploadError;
			uploadedLogoPath = candidatePath;
			nextLogoPath = candidatePath;
		}

		const { error } = await supabaseClient
			.from("photos")
			.update({
				category_title: presentationTitleInput.value.trim() || null,
				category_logo_path: nextLogoPath
			})
			.eq("category", category);
		if (error) throw error;
	} catch (error) {
		let cleanupMessage = "";
		if (uploadedLogoPath) {
			try {
				const { error: cleanupError } = await supabaseClient.storage.from("gallery").remove([uploadedLogoPath]);
				if (cleanupError) cleanupMessage = ` No se pudo borrar el logo nuevo que quedó sin guardar: ${cleanupError.message}`;
			} catch (cleanupError) {
				cleanupMessage = ` No se pudo limpiar el logo nuevo que quedó sin guardar: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`;
			}
		}
		adminStatus.textContent = `No se pudieron guardar el título y el logo: ${error instanceof Error ? error.message : String(error)}.${cleanupMessage}`;
		savePresentationButton.disabled = false;
		return;
	}

	let warning = "";
	if (previousLogoPath && previousLogoPath !== nextLogoPath) {
		warning = await removeUnusedCategoryLogo(previousLogoPath);
	}
	try {
		await loadCloudPhotos();
		if (currentCategory === category) await renderCategory(category);
	} catch (error) {
		warning += ` No se pudo actualizar la vista: ${error instanceof Error ? error.message : String(error)}. Recargá la página para ver los cambios.`;
	}
	adminStatus.textContent = `Título y logo de "${categoryName}" guardados.${warning}`;
	savePresentationButton.disabled = !categoryPresentationAvailable;
}

function refreshMostLikedCategory() {
	const topPhotos = cloudPhotos
		.map((photo, index) => ({ photo, index, likes: Number(photo.likes_count) || 0 }))
		.filter(({ likes }) => likes > 0)
		.sort((left, right) => right.likes - left.likes || left.index - right.index)
		.slice(0, 7);
	const category = {
		name: "Top",
		folder: "",
		photos: [],
		cloudUrls: {},
		displayNames: {},
		cameraModels: {},
		cloudIds: {},
		likes: {},
		instagram: {}
	};

	topPhotos.forEach(({ photo, likes }, index) => {
		const photoKey = String(photo.id);
		const publicFileUrl = storageImageUrl(photo.storage_path);
		category.photos.push(photoKey);
		category.cloudUrls[photoKey] = publicFileUrl;
		category.displayNames[photoKey] = photo.display_name || photo.file_name;
		category.cameraModels[photoKey] = photo.camera_model || "";
		category.cloudIds[photoKey] = photo.id;
		category.likes[photoKey] = likes;
		category.instagram[photoKey] = photo.instagram_url || "";
	});
	categories[MOST_LIKED_CATEGORY_KEY] = category;

	const categoryNav = document.querySelector(".category-nav");
	let mostLikedButton = categoryNav.querySelector(`[data-category="${MOST_LIKED_CATEGORY_KEY}"]`);
	if (!mostLikedButton) {
		mostLikedButton = document.createElement("button");
		mostLikedButton.className = "category-button";
		mostLikedButton.type = "button";
		mostLikedButton.dataset.category = MOST_LIKED_CATEGORY_KEY;
		mostLikedButton.textContent = "Top";
		mostLikedButton.addEventListener("click", () => renderCategory(MOST_LIKED_CATEGORY_KEY));
	}
	categoryNav.appendChild(mostLikedButton);
	requestAnimationFrame(updateCategoryNavOverflow);

	if (currentCategory === MOST_LIKED_CATEGORY_KEY) renderCategory(MOST_LIKED_CATEGORY_KEY);
}

function applyCategoryOrder(categoryKeys) {
	const categoryNav = document.querySelector(".category-nav");
	const orderedButtons = categoryKeys.map((key) => categoryNav.querySelector(`.category-button[data-category="${CSS.escape(key)}"]`)).filter(Boolean);
	const remainingButtons = [...categoryNav.querySelectorAll(".category-button")].filter((button) => !categoryKeys.includes(button.dataset.category));
	[...orderedButtons, ...remainingButtons].forEach((button) => categoryNav.appendChild(button));
	requestAnimationFrame(updateCategoryNavOverflow);

	["#upload-category", "#edit-category"].forEach((selector) => {
		const categorySelect = document.querySelector(selector);
		const orderedOptions = categoryKeys.map((key) => [...categorySelect.options].find((option) => option.value === key)).filter(Boolean);
		const remainingOptions = [...categorySelect.options].filter((option) => !categoryKeys.includes(option.value));
		[...orderedOptions, ...remainingOptions].forEach((option) => categorySelect.appendChild(option));
	});
}

function escapeHtml(value) {
	return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
}

async function loadAdminStatistics() {
	if (!supabaseClient) {
		statisticsStatus.textContent = "Supabase no está configurado; no se pueden cargar las estadísticas.";
		return;
	}
	statisticsRefresh.disabled = true;
	statisticsLikes.textContent = "—";
	statisticsPhotos.textContent = "—";
	statisticsCategories.textContent = "—";
	statisticsStatus.textContent = "Actualizando estadísticas...";
	const { data, error } = await supabaseClient
		.from("photos")
		.select("category, category_name, display_name, file_name, likes_count")
		.order("likes_count", { ascending: false });
	statisticsRefresh.disabled = false;
	if (error) {
		statisticsTopPhotos.replaceChildren();
		statisticsStatus.textContent = `No se pudieron cargar las estadísticas. Comprueba que ejecutaste supabase-setup.sql en Supabase. Detalle: ${error.message}`;
		return;
	}

	const photos = data || [];
	const totalLikes = photos.reduce((total, photo) => total + Number(photo.likes_count || 0), 0);
	const categoryNames = new Set(photos.map((photo) => photo.category));
	statisticsLikes.textContent = totalLikes.toLocaleString("es");
	statisticsPhotos.textContent = photos.length.toLocaleString("es");
	statisticsCategories.textContent = categoryNames.size.toLocaleString("es");
	const topPhotos = photos.filter((photo) => Number(photo.likes_count) > 0).slice(0, 5);
	statisticsTopPhotos.innerHTML = topPhotos.length
		? topPhotos.map((photo) => `<li>
			<span class="statistics-photo-label">
				<strong>${escapeHtml(photo.display_name || photo.file_name || "Foto sin nombre")}</strong>
				<small>${escapeHtml(photo.category_name || photo.category || "Sin temática")}</small>
			</span>
			<strong class="statistics-photo-likes">${Number(photo.likes_count).toLocaleString("es")} ♥</strong>
		</li>`).join("")
		: "";
	statisticsStatus.textContent = totalLikes
		? "Estadísticas actualizadas. No se guarda la identidad de quienes dieron like."
		: "Todavía no hay likes registrados en las fotos.";
}

function renderPhotoManager() {
	if (!cloudPhotos.length) {
		editCategorySelect.replaceChildren(new Option("Sin temáticas disponibles", ""));
		editCategorySelect.disabled = true;
		photoManager.innerHTML = "<p>Aún no hay fotos en la nube.</p>";
		return;
	}
	const grouped = cloudPhotos.reduce((groups, photo) => {
		(groups[photo.category] ||= { name: photo.category_name || photo.category, photos: [] }).photos.push(photo);
		return groups;
	}, {});
	const categoryKeys = Object.keys(grouped);
	const displayedCategoryKeys = pendingCategoryOrder
		? [...pendingCategoryOrder.filter((key) => grouped[key]), ...categoryKeys.filter((key) => !pendingCategoryOrder.includes(key))]
		: categoryKeys;
	const previousCategory = editCategorySelect.value;
	editCategorySelect.replaceChildren(...categoryKeys.map((category) => {
		const option = new Option(grouped[category].name, category);
		option.dataset.category = category;
		return option;
	}));
	editCategorySelect.disabled = false;
	editCategorySelect.value = grouped[previousCategory] ? previousCategory : categoryKeys[0];
	const selectedCategory = editCategorySelect.value;
	const category = selectedCategory;
	const group = grouped[selectedCategory];
	const categoryOrderManager = categoryKeys.length > 1 ? `
		<section class="category-order-manager">
			<h4>Ordenar temáticas</h4>
			<p>Arrastra las temáticas para cambiar su orden en la galería.</p>
			${categoryOrderingAvailable ? "" : `<p class="photo-order-warning">Para habilitar el orden de temáticas, ejecuta el archivo supabase-setup.sql actualizado en el SQL Editor de Supabase.</p>`}
			<div class="category-order-list">
				${displayedCategoryKeys.map((category) => `<div class="category-order-item" data-category="${escapeHtml(category)}" ${categoryOrderingAvailable ? 'draggable="true"' : ""}>
					<span class="category-order-handle" aria-hidden="true">⠿</span>
					<span>${escapeHtml(grouped[category].name)}</span>
				</div>`).join("")}
			</div>
			<button type="button" class="save-category-order" ${categoryOrderingAvailable ? "" : "disabled"}>Guardar orden de temáticas</button>
		</section>` : "";
	const selectedCategoryMarkup = `
		<div class="photo-manager-group" data-category="${escapeHtml(category)}">
			<label>Nombre de temática<input class="category-name-input" value="${escapeHtml(group.name)}" data-category="${escapeHtml(category)}"></label>
			<button type="button" class="delete-category" data-category="${escapeHtml(category)}">Borrar toda la temática</button>
			<button type="button" class="save-photo-order" data-category="${escapeHtml(category)}" ${photoOrderingAvailable ? "" : "disabled"}>Guardar orden</button>
			${orderedPhotosForCategory(category, group.photos).map((photo) => {
				const publicFileUrl = storageImageUrl(photo.storage_path);
				return `<div class="photo-manager-item" data-id="${photo.id}">
					<button type="button" class="photo-order-handle" aria-label="Arrastrar para ordenar" title="Arrastra para cambiar el orden">⠿</button>
					<img src="${publicFileUrl}" alt="" loading="lazy" decoding="async">
					<div class="photo-manager-fields">
						<small title="Archivo original: ${escapeHtml(photo.file_name)}">${escapeHtml(photo.camera_model || photo.file_name)}</small>
						<input class="photo-name-input" aria-label="Nombre de la foto" value="${escapeHtml(photo.display_name || photo.file_name)}" data-id="${photo.id}">
						<input class="camera-model-input" aria-label="Cámara o celular de la foto" value="${escapeHtml(photo.camera_model || "")}" placeholder="Cámara o celular (EXIF)" data-id="${photo.id}" ${cameraMetadataAvailable ? "" : "disabled"}>
						<input class="instagram-input" aria-label="Instagram del modelo" value="${escapeHtml(photo.instagram_url || "")}" placeholder="Instagram del modelo" data-id="${photo.id}">
						<button type="button" class="save-photo" data-id="${photo.id}">Guardar cambios</button>
					</div>
					<button type="button" class="delete-photo" data-id="${photo.id}" data-path="${escapeHtml(photo.storage_path)}">Borrar</button>
				</div>`;
			}).join("")}
		</div>`;
	photoManager.innerHTML = `${cameraMetadataAvailable ? "" : `<p class="photo-order-warning">Para guardar el modelo de cámara, ejecuta el archivo supabase-setup.sql actualizado en Supabase.</p>`}${photoOrderingAvailable ? "" : `<p class="photo-order-warning">Para habilitar el orden manual de las fotos, ejecuta el archivo supabase-setup.sql actualizado en el SQL Editor de Supabase.</p>`}${categoryOrderManager}${selectedCategoryMarkup}`;
	photoManager.querySelectorAll(".save-photo").forEach((button) => button.addEventListener("click", () => savePhotoDetails(button)));
	photoManager.querySelectorAll(".delete-photo").forEach((button) => button.addEventListener("click", () => deletePhoto(button)));
	photoManager.querySelectorAll(".delete-category").forEach((button) => button.addEventListener("click", () => deleteCategory(button)));
	photoManager.querySelectorAll(".save-photo-order").forEach((button) => button.addEventListener("click", () => savePhotoOrder(button)));
	const categoryOrderList = photoManager.querySelector(".category-order-list");
	if (categoryOrderList) {
		categoryOrderList.querySelectorAll(".category-order-item").forEach((item) => {
			item.addEventListener("dragstart", (event) => {
				draggedCategoryKey = item.dataset.category;
				event.dataTransfer.effectAllowed = "move";
				event.dataTransfer.setData("text/plain", draggedCategoryKey);
				item.classList.add("dragging");
			});
			item.addEventListener("dragend", () => {
				draggedCategoryKey = null;
				item.classList.remove("dragging");
			});
			item.addEventListener("dragover", (event) => event.preventDefault());
			item.addEventListener("drop", (event) => {
				event.preventDefault();
				const source = categoryOrderList.querySelector(`.category-order-item[data-category="${CSS.escape(draggedCategoryKey)}"]`);
				if (!source || source === item) return;
				const items = [...categoryOrderList.querySelectorAll(".category-order-item")];
				if (items.indexOf(source) < items.indexOf(item)) categoryOrderList.insertBefore(source, item.nextSibling);
				else categoryOrderList.insertBefore(source, item);
				pendingCategoryOrder = [...categoryOrderList.querySelectorAll(".category-order-item")].map((entry) => entry.dataset.category);
				adminStatus.textContent = "Orden de temáticas cambiado. Guarda para actualizar la galería.";
			});
		});
		photoManager.querySelector(".save-category-order")?.addEventListener("click", saveCategoryOrder);
	}
	photoManager.querySelectorAll(".photo-manager-item").forEach((item) => {
		item.draggable = photoOrderingAvailable;
		item.addEventListener("dragstart", (event) => {
			draggedPhotoId = item.dataset.id;
			event.dataTransfer.effectAllowed = "move";
			event.dataTransfer.setData("text/plain", draggedPhotoId);
			item.classList.add("dragging");
		});
		item.addEventListener("dragend", () => {
			draggedPhotoId = null;
			item.classList.remove("dragging");
		});
		item.addEventListener("dragover", (event) => event.preventDefault());
		item.addEventListener("drop", (event) => {
			event.preventDefault();
			const group = item.closest(".photo-manager-group");
			const source = group.querySelector(`.photo-manager-item[data-id="${draggedPhotoId}"]`);
			if (!source || source === item) return;
			const items = [...group.querySelectorAll(".photo-manager-item")];
			if (items.indexOf(source) < items.indexOf(item)) group.insertBefore(source, item.nextSibling);
			else group.insertBefore(source, item);
			const ids = [...group.querySelectorAll(".photo-manager-item")].map((photo) => photo.dataset.id);
			pendingPhotoOrders.set(group.dataset.category, ids);
			adminStatus.textContent = "Orden cambiado. Guarda el orden para aplicarlo a la galería.";
		});
	});
}

async function saveCategoryOrder() {
	if (!pendingCategoryOrder) return;
	if (!categoryOrderingAvailable) {
		adminStatus.textContent = "Ejecuta primero el archivo supabase-setup.sql actualizado en Supabase.";
		return;
	}
	const button = photoManager.querySelector(".save-category-order");
	button.disabled = true;
	const { error } = await supabaseClient.rpc("reorder_categories", {
		p_category_keys: pendingCategoryOrder
	});
	button.disabled = false;
	if (error) {
		adminStatus.textContent = `No se pudo guardar el orden de temáticas: ${error.message}`;
		return;
	}
	pendingCategoryOrder = null;
	adminStatus.textContent = "Orden de temáticas guardado.";
	await loadCloudPhotos();
	renderCategory(currentCategory);
}

function orderedPhotosForCategory(category, photos) {
	const order = pendingPhotoOrders.get(category);
	if (!order) return photos;
	const photosById = new Map(photos.map((photo) => [String(photo.id), photo]));
	return [...order.map((id) => photosById.get(String(id))).filter(Boolean), ...photos.filter((photo) => !order.includes(String(photo.id)))];
}

async function savePhotoOrder(button) {
	const category = button.dataset.category;
	const photoIds = pendingPhotoOrders.get(category);
	if (!photoIds) return;
	if (!photoOrderingAvailable) {
		adminStatus.textContent = "Ejecuta primero el archivo supabase-setup.sql actualizado en Supabase.";
		return;
	}
	button.disabled = true;
	const { error } = await supabaseClient.rpc("reorder_photos", {
		p_category: category,
		p_photo_ids: photoIds.map(Number)
	});
	button.disabled = false;
	if (error) {
		adminStatus.textContent = `No se pudo guardar el orden: ${error.message}`;
		return;
	}
	pendingPhotoOrders.delete(category);
	adminStatus.textContent = "Orden de fotos guardado.";
	await loadCloudPhotos();
	renderCategory(currentCategory);
}

function instagramUrl(value) {
	const cleanValue = value.trim();
	if (!cleanValue) return "";
	if (cleanValue.startsWith("@")) return `https://www.instagram.com/${cleanValue.slice(1)}/`;
	if (/^instagram\.com\//i.test(cleanValue)) return `https://www.${cleanValue}`;
	if (/^https?:\/\//i.test(cleanValue)) {
		try {
			const url = new URL(cleanValue);
			if (url.hostname === "instagram.com" || url.hostname.endsWith(".instagram.com")) return url.href;
		} catch {
			return "";
		}
		return "";
	}
	return `https://www.instagram.com/${cleanValue}/`;
}

function instagramHandle(value) {
	try {
		const pathPart = new URL(value).pathname.split("/").filter(Boolean)[0];
		return pathPart ? `@${decodeURIComponent(pathPart)}` : "Instagram";
	} catch {
		return "Instagram";
	}
}

async function savePhotoDetails(button) {
	const fields = button.closest(".photo-manager-fields");
	const displayName = fields.querySelector(".photo-name-input").value.trim();
	const cameraModel = fields.querySelector(".camera-model-input").value.trim();
	const instagram = instagramUrl(fields.querySelector(".instagram-input").value);
	const updates = { display_name: displayName || "Foto", instagram_url: instagram || null };
	if (cameraMetadataAvailable) updates.camera_model = cameraModel || null;
	const { error } = await supabaseClient.from("photos").update(updates).eq("id", button.dataset.id);
	adminStatus.textContent = error ? error.message : "Cambios guardados.";
	if (!error) {
		await loadCloudPhotos();
		renderCategory(currentCategory);
	}
}

async function saveAllAdminChanges() {
	const saveButton = document.querySelector("#save-all-changes");
	const jobs = [];
	const photosById = new Map(cloudPhotos.map((photo) => [String(photo.id), photo]));
	const photoManagerGroup = photoManager.querySelector(".photo-manager-group");
	const categoryNameInput = photoManagerGroup?.querySelector(".category-name-input");
	if (categoryNameInput) {
		const category = categoryNameInput.dataset.category;
		const name = categoryNameInput.value.trim();
		if (name !== (categories[category]?.name || "")) {
			jobs.push({
				label: `Nombre de temática "${category}"`,
				run: () => supabaseClient.from("photos").update({ category_name: name }).eq("category", category)
			});
		}
	}

	photoManager.querySelectorAll(".photo-manager-item").forEach((item) => {
		const photo = photosById.get(item.dataset.id);
		if (!photo) return;
		const displayName = item.querySelector(".photo-name-input").value.trim() || "Foto";
		const cameraModel = item.querySelector(".camera-model-input").value.trim();
		const instagram = instagramUrl(item.querySelector(".instagram-input").value);
		const updates = {};
		if (displayName !== (photo.display_name || photo.file_name)) updates.display_name = displayName;
		if (cameraMetadataAvailable && cameraModel !== (photo.camera_model || "")) updates.camera_model = cameraModel || null;
		if (instagram !== (photo.instagram_url || "")) updates.instagram_url = instagram || null;
		if (Object.keys(updates).length) {
			jobs.push({
				label: `Cambios de la foto "${photo.display_name || photo.file_name}"`,
				run: () => supabaseClient.from("photos").update(updates).eq("id", photo.id)
			});
		}
	});

	if (pendingCategoryOrder) {
		jobs.push({
			label: "Orden de temáticas",
			run: () => supabaseClient.rpc("reorder_categories", { p_category_keys: pendingCategoryOrder })
		});
	}
	pendingPhotoOrders.forEach((photoIds, category) => {
		jobs.push({
			label: `Orden de fotos de "${categories[category]?.name || category}"`,
			run: () => supabaseClient.rpc("reorder_photos", {
				p_category: category,
				p_photo_ids: photoIds.map(Number)
			})
		});
	});

	if (!jobs.length) {
		adminStatus.textContent = "No hay cambios pendientes por guardar.";
		return;
	}

	saveButton.disabled = true;
	adminStatus.textContent = "Guardando todos los cambios...";
	const results = await Promise.all(jobs.map(async (job) => {
		try {
			const { error } = await job.run();
			return { label: job.label, error: error?.message || null };
		} catch (error) {
			return { label: job.label, error: error instanceof Error ? error.message : String(error) };
		}
	}));
	saveButton.disabled = false;
	const failures = results.filter((result) => result.error);
	if (failures.length) {
		adminStatus.textContent = `No se pudieron guardar todos los cambios: ${failures.map((result) => `${result.label}: ${result.error}`).join("; ")}`;
		return;
	}

	pendingCategoryOrder = null;
	pendingPhotoOrders.clear();
	await loadCloudPhotos();
	renderCategory(currentCategory);
	adminStatus.textContent = "Todos los cambios se guardaron correctamente.";
}

async function optimizeExistingPhotos() {
	convertExistingPhotosButton.disabled = true;
	try {
		const photos = [];
		const pageSize = 100;
		for (let offset = 0; ; offset += pageSize) {
			const { data, error } = await supabaseClient
				.from("photos")
				.select("id, category, file_name, storage_path")
				.order("id", { ascending: true })
				.range(offset, offset + pageSize - 1);
			if (error) throw error;
			photos.push(...data);
			if (data.length < pageSize) break;
		}

		if (!photos.length) {
			adminStatus.textContent = "No hay fotos guardadas para optimizar.";
			return;
		}
		if (!window.confirm(`Se revisarán ${photos.length} foto(s). Esto descargará los archivos guardados y consumirá transferencia. Las imágenes mayores a ${webpMaxDimension}px se reducirán con calidad ${Math.round(webpQuality * 100)}; las que ya estén dentro del límite no se volverán a codificar. Cada reemplazo se hará solo después de confirmar que el nuevo WebP quedó guardado y vinculado. ¿Continuar?`)) return;

		const bucket = supabaseClient.storage.from("gallery");
		let optimizedCount = 0;
		let unchangedCount = 0;
		const failures = [];
		for (const [index, photo] of photos.entries()) {
			adminStatus.textContent = `Revisando foto ${index + 1} de ${photos.length}...`;
			let convertedPath = "";
			let uploaded = false;
			let databaseUpdated = false;
			try {
				const { data: originalBlob, error: downloadError } = await bucket.download(photo.storage_path);
				if (downloadError) throw downloadError;
				if (!originalBlob) throw new Error("No se recibió el archivo original.");

				const sourceFile = new File([originalBlob], photo.file_name || `foto-${photo.id}`, {
					type: originalBlob.type || "application/octet-stream"
				});
				const webpFile = await convertImageToWebP(sourceFile);
				if (webpFile === sourceFile && /\.webp$/i.test(photo.storage_path)) {
					unchangedCount += 1;
					continue;
				}
				convertedPath = `${photo.category}/${Date.now()}-${photo.id}-${Math.random().toString(36).slice(2, 10)}.webp`;

				const { error: uploadError } = await bucket.upload(convertedPath, webpFile, {
					upsert: false,
					cacheControl: "31536000",
					contentType: "image/webp"
				});
				if (uploadError) throw uploadError;
				uploaded = true;

				const { error: updateError } = await supabaseClient
					.from("photos")
					.update({ storage_path: convertedPath })
					.eq("id", photo.id)
					.select("id")
					.single();
				if (updateError) throw updateError;
				databaseUpdated = true;
				optimizedCount += 1;

				const { error: removeError } = await bucket.remove([photo.storage_path]);
				if (removeError) throw new Error(`El registro ya apunta al WebP, pero no se pudo borrar el original: ${removeError.message}`);
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				const state = databaseUpdated
					? " El registro ya usa el WebP; el original se conserva."
					: uploaded
						? " El original se conserva; el WebP subido puede quedar sin vincular."
						: " El original se conserva.";
				failures.push(`${photo.file_name}: ${message}.${state}`);
			}
		}

		let refreshError = "";
		try {
			await loadCloudPhotos();
			await renderCategory(currentCategory);
		} catch (error) {
			refreshError = error instanceof Error ? error.message : String(error);
		}

		const failureSummary = failures.length
			? ` Errores (${failures.length}): ${failures.slice(0, 5).join("; ")}${failures.length > 5 ? "; ..." : ""}`
			: "";
		adminStatus.textContent = `Optimización terminada: ${optimizedCount} optimizada(s), ${unchangedCount} ya estaban dentro del límite, ${failures.length} error(es).${failureSummary}${refreshError ? ` No se pudo actualizar la galería: ${refreshError}` : ""}`;
	} catch (error) {
		adminStatus.textContent = `No se pudo iniciar la optimización de fotos existentes: ${error instanceof Error ? error.message : String(error)}`;
	} finally {
		convertExistingPhotosButton.disabled = false;
	}
}

async function deletePhoto(button) {
	if (!window.confirm("¿Borrar esta foto definitivamente?")) return;
	const photo = cloudPhotos.find((entry) => String(entry.id) === button.dataset.id);
	const { error: storageError } = await supabaseClient.storage.from("gallery").remove([button.dataset.path]);
	if (storageError) {
		adminStatus.textContent = storageError.message;
		return;
	}
	const { error } = await supabaseClient.from("photos").delete().eq("id", button.dataset.id);
	adminStatus.textContent = error ? error.message : "Foto borrada.";
	if (!error) {
		const logoWarning = await removeUnusedCategoryLogo(photo?.category_logo_path);
		await loadCloudPhotos();
		renderCategory(currentCategory);
		adminStatus.textContent = `Foto borrada.${logoWarning}`;
	}
}

async function deleteCategory(button) {
	const category = button.dataset.category;
	const categoryName = categories[category]?.name || category;
	if (!window.confirm(`¿Borrar toda la temática "${categoryName}" y sus fotos?`)) return;
	const photos = cloudPhotos.filter((photo) => photo.category === category);
	const categoryLogoPath = photos[0]?.category_logo_path;
	const { error: storageError } = await supabaseClient.storage.from("gallery").remove(photos.map((photo) => photo.storage_path));
	if (storageError) {
		adminStatus.textContent = storageError.message;
		return;
	}
	const { error } = await supabaseClient.from("photos").delete().eq("category", category);
	adminStatus.textContent = error ? error.message : `Temática "${categoryName}" borrada.`;
	if (!error) {
		const logoWarning = await removeUnusedCategoryLogo(categoryLogoPath);
		await loadCloudPhotos();
		const categoryButton = document.querySelector(`.category-button[data-category="${category}"]`);
		categoryButton?.remove();
		["#upload-category", "#edit-category"].forEach((selector) => {
			[...document.querySelector(selector).options].find((option) => option.value === category)?.remove();
		});
		if (currentCategory === category) renderCategory("freestyle");
		adminStatus.textContent = `Temática "${categoryName}" borrada.${logoWarning}`;
	}
}

function showPhoto(index, animate = true) {
	const totalPhotos = categories[currentCategory].photos.length;
	if (!totalPhotos) return;
	photoCards[currentPhoto]?.classList.remove("is-current");
	currentPhoto = (index + totalPhotos) % totalPhotos;
	galleryTrack.style.transition = animate ? "transform 0.65s cubic-bezier(.22,.68,0,1)" : "none";
	galleryTrack.style.transform = `translateX(-${currentPhoto * 100}%)`;
	photoCards[currentPhoto]?.classList.add("is-current");
	if (!animate) requestAnimationFrame(() => { galleryTrack.style.transition = "transform 0.65s cubic-bezier(.22,.68,0,1)"; });
	renderCollectionTools();
}

function updateCategoryBackground() {
	const category = categories[currentCategory];
	if (!category?.photos.length) return;
	currentBackgroundPhoto %= category.photos.length;
	const fileName = category.photos[currentBackgroundPhoto];
	const imageUrl = new URL(
		category.cloudUrls?.[fileName] || `fotos/${category.folder}/${fileName}`,
		document.baseURI
	).href;
	const incomingImage = new Image();
	incomingImage.src = imageUrl;
	const previousLayer = backgroundLayers[activeBackgroundLayer];
	const nextLayerIndex = (activeBackgroundLayer + 1) % backgroundLayers.length;
	const nextLayer = backgroundLayers[nextLayerIndex];
	nextLayer.style.backgroundImage = `url("${imageUrl}")`;
	void nextLayer.offsetWidth;
	nextLayer.classList.add("active");
	previousLayer.classList.remove("active");
	activeBackgroundLayer = nextLayerIndex;

	applyPhotoPalette(imageUrl);
}

function renderCollectionTools() {
	const category = categories[currentCategory];
	const fileName = category.photos[currentPhoto];
	if (!fileName) {
		collectionTools.innerHTML = "";
		return;
	}
	const photoId = category.cloudIds?.[fileName];
	const localKey = `liked-local-${currentCategory}-${fileName}`;
	const likeCount = category.likes?.[fileName] || (localStorage.getItem(localKey) ? 1 : 0);
	const liked = photoId ? localStorage.getItem(`liked-photo-${photoId}`) : localStorage.getItem(localKey);
	const instagram = category.instagram?.[fileName];
	const instagramName = instagram ? instagramHandle(instagram) : "Instagram";
	const cameraModel = category.cameraModels?.[fileName] || "Cámara no disponible";
	collectionTools.innerHTML = `<strong class="collection-tool-name" title="${escapeHtml(cameraModel)}"><span class="camera-mark" aria-hidden="true"></span>${escapeHtml(cameraModel)}</strong>
		${instagram ? `<a class="collection-tool-instagram" href="${escapeHtml(instagram)}" title="${escapeHtml(instagramName)}" target="_blank" rel="noopener noreferrer"><span class="instagram-mark" aria-hidden="true"></span> ${escapeHtml(instagramName)} ↗</a>` : `<span class="collection-tool-instagram instagram-empty"><span class="instagram-mark" aria-hidden="true"></span> Instagram</span>`}
		<button class="collection-tool-like like-button${liked ? " liked" : ""}" type="button" data-id="${photoId || ""}" data-local-key="${localKey}" aria-label="Me gusta"><span class="heart-icon" aria-hidden="true">♡</span><span class="like-count">${likeCount}</span></button>`;
	collectionTools.querySelector(".collection-tool-like").addEventListener("click", (event) => likePhoto(event.currentTarget));
}

async function likePhoto(button) {
	const photoId = button.dataset.id;
	const likedKey = button.dataset.localKey || `liked-photo-${photoId}`;
	if (localStorage.getItem(likedKey)) return;
	if (!photoId) {
		localStorage.setItem(likedKey, "true");
		button.classList.add("liked");
		button.querySelector(".like-count").textContent = Number(button.querySelector(".like-count").textContent) + 1;
		return;
	}
	button.disabled = true;
	const { error } = await supabaseClient.rpc("increment_photo_like", { photo_id: Number(photoId) });
	if (error) {
		button.disabled = false;
		return;
	}
	localStorage.setItem(likedKey, "true");
	button.classList.add("liked");
	button.querySelector(".like-count").textContent = Number(button.querySelector(".like-count").textContent) + 1;
	const photo = cloudPhotos.find((item) => String(item.id) === String(photoId));
	if (photo) photo.likes_count = Number(photo.likes_count || 0) + 1;
	Object.values(categories).forEach((category) => {
		const fileName = category.photos.find((name) => String(category.cloudIds?.[name]) === String(photoId));
		if (fileName) category.likes[fileName] = Number(category.likes?.[fileName] || 0) + 1;
	});
	refreshMostLikedCategory();
}

previousButton.addEventListener("click", () => showPhoto(currentPhoto - 1));
nextButton.addEventListener("click", () => showPhoto(currentPhoto + 1));

galleryTrack.addEventListener("click", (event) => {
	const image = event.target instanceof Element ? event.target.closest(".photo-placeholder") : null;
	if (!image) return;
	const index = photoCards.findIndex((card) => card.contains(image));
	if (index >= 0) openLightbox(index);
});

async function renderCategory(categoryKey) {
	const category = categories[categoryKey];
	if (!category) return;
	const renderVersion = ++categoryRenderVersion;
	currentCategory = categoryKey;
	currentBackgroundPhoto = 0;
	heroCategoryTitle.textContent = category.categoryTitle || category.name;
	const categoryLogoPath = category.categoryLogoPath || "";
	heroCategoryTitle.hidden = Boolean(categoryLogoPath);
	if (categoryLogoPath) {
		heroCategoryLogo.src = category.categoryLogoUrl || storageImageUrl(categoryLogoPath);
		heroCategoryLogo.alt = `Logo de ${category.name}`;
		heroCategoryLogo.hidden = false;
		heroCategoryLogo.onerror = () => {
			heroCategoryLogo.hidden = true;
			if (currentCategory === categoryKey) heroCategoryTitle.hidden = false;
		};
	} else {
		heroCategoryLogo.hidden = true;
		heroCategoryLogo.removeAttribute("src");
		heroCategoryLogo.alt = "";
		heroCategoryLogo.onerror = null;
	}
	categoryTitle.textContent = category.name;
	categoryTitle.classList.remove("title-enter");
	void categoryTitle.offsetWidth;
	categoryTitle.classList.add("title-enter");
	if (!category.photos.length) {
		photoPaletteRequest += 1;
		backgroundLayers.forEach((layer) => {
			layer.classList.remove("active");
			layer.style.backgroundImage = "";
		});
		activeBackgroundLayer = 0;
		document.documentElement.style.removeProperty("--photo-accent");
		document.documentElement.style.removeProperty("--photo-accent-soft");
	} else {
		updateCategoryBackground();
	}
	document.querySelectorAll(".category-button").forEach((button) => {
		button.classList.toggle("active", button.dataset.category === categoryKey);
	});

	const imagePath = (fileName) => category.cloudUrls?.[fileName] || `fotos/${category.folder}/${fileName}`;
	heroGroups = [[]];
	currentHeroSlide = 0;
	heroTrack.innerHTML = "";
	galleryTrack.innerHTML = category.photos.length ? category.photos.map((fileName, index) => {
		return `<article class="photo-card">
			<img class="photo-placeholder" src="${escapeHtml(imagePath(fileName))}" alt="Foto de ${escapeHtml(category.name)} ${index + 1}" loading="lazy" decoding="async">
			<div class="caption"><span>${String(index + 1).padStart(2, "0")}</span></div>
		</article>`;
	}).join("") : `<p class="empty-category">${categoryKey === MOST_LIKED_CATEGORY_KEY ? "Todavía no hay fotos con likes." : "Todavía no hay fotos en esta temática."}</p>`;
	photoCards = [...galleryTrack.querySelectorAll(".photo-card")];
	currentPhoto = 0;
	showPhoto(0);
	const nextHeroGroups = category.photos.length
		? await createHeroGroups(categoryKey, imagePath)
		: [[]];
	if (renderVersion !== categoryRenderVersion || currentCategory !== categoryKey) return;
	heroGroups = nextHeroGroups;
	const renderGroup = (group) => `<div class="hero-slide-group" data-count="${group.length}">${group.map((fileName, index) =>
		`<div class="hero-slide-frame"><img class="hero-slide" src="${escapeHtml(imagePath(fileName))}" alt="Foto de ${escapeHtml(category.name)} ${index + 1}" loading="eager" decoding="async"></div>`
	).join("")}</div>`;
	heroTrack.innerHTML = heroGroups.map(renderGroup).join("") + renderGroup(heroGroups[0]);
	currentHeroSlide = 0;
	moveHeroCarousel(false);
}

function openLightbox(index) {
	const category = categories[currentCategory];
	if (!category.photos.length) return;
	lightboxIndex = (index + category.photos.length) % category.photos.length;
	const fileName = category.photos[lightboxIndex];
	lightboxImage.src = category.cloudUrls?.[fileName] || `fotos/${category.folder}/${fileName}`;
	lightboxImage.alt = category.displayNames?.[fileName] || fileName;
	lightboxCaption.textContent = category.displayNames?.[fileName] || fileName;
	lightbox.classList.add("open");
	lightbox.setAttribute("aria-hidden", "false");
}

function closeLightbox() {
	lightbox.classList.remove("open");
	lightbox.setAttribute("aria-hidden", "true");
}

function moveLightbox(step) {
	openLightbox(lightboxIndex + step);
}

document.querySelector("#lightbox-close").addEventListener("click", closeLightbox);
document.querySelector("#lightbox-previous").addEventListener("click", () => moveLightbox(-1));
document.querySelector("#lightbox-next").addEventListener("click", () => moveLightbox(1));
lightbox.addEventListener("click", (event) => {
	if (event.target === lightbox) closeLightbox();
});
document.addEventListener("keydown", (event) => {
	if (event.key === "Escape" && adminPanel.classList.contains("open")) {
		closeAdminPanel();
		return;
	}
	if (!lightbox.classList.contains("open")) return;
	if (event.key === "Escape") closeLightbox();
	if (event.key === "ArrowLeft") moveLightbox(-1);
	if (event.key === "ArrowRight") moveLightbox(1);
});

async function createHeroGroups(categoryKey, imagePath) {
	const photos = categories[categoryKey].photos;
	const portraitPhotos = [];
	const slides = [];
	const dimensions = await Promise.all(photos.map((fileName) => {
		const fullSrc = imagePath(fileName);
		const src = fullSrc;
		if (!imageDimensionsCache.has(src)) {
			imageDimensionsCache.set(src, new Promise((resolve) => {
				const image = new Image();
				image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
				image.onerror = () => {
					console.error(`No se pudieron obtener las dimensiones de la imagen: ${src}`);
					resolve(null);
				};
				image.src = src;
			}));
		}
		return imageDimensionsCache.get(src);
	}));
	photos.forEach((fileName, index) => {
		const size = dimensions[index];
		if (size && size.width >= size.height) {
			slides.push({ photos: [fileName], firstIndex: index });
			return;
		}
		portraitPhotos.push({ fileName, index });
	});

	const groupCount = heroPortraitLimit === 2 && portraitPhotos.length > 2 && portraitPhotos.length % 2 === 1
		? Math.floor(portraitPhotos.length / 2)
		: Math.ceil(portraitPhotos.length / heroPortraitLimit);
	if (groupCount) {
		const baseGroupSize = Math.floor(portraitPhotos.length / groupCount);
		const largerGroupCount = portraitPhotos.length % groupCount;
		let photoIndex = 0;
		for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
			const groupSize = baseGroupSize + (groupIndex < largerGroupCount ? 1 : 0);
			const group = portraitPhotos.slice(photoIndex, photoIndex + groupSize);
			slides.push({
				photos: group.map((photo) => photo.fileName),
				firstIndex: group[0].index
			});
			photoIndex += groupSize;
		}
	}
	return slides.sort((a, b) => a.firstIndex - b.firstIndex).map((slide) => slide.photos);
}

function moveHeroCarousel(withAnimation = true) {
	heroTrack.style.transition = withAnimation ? "transform 0.8s ease" : "none";
	heroTrack.style.transform = `translateX(-${currentHeroSlide * 100}%)`;
}

function waitForImageLoad(image) {
	if (image.complete) {
		return image.naturalWidth > 0
			? Promise.resolve()
			: Promise.reject(new Error(`No se pudo cargar la imagen inicial: ${image.currentSrc || image.src}`));
	}
	return new Promise((resolve, reject) => {
		image.addEventListener("load", resolve, { once: true });
		image.addEventListener("error", () => {
			reject(new Error(`No se pudo cargar la imagen inicial: ${image.currentSrc || image.src}`));
		}, { once: true });
	});
}

async function bootGallery() {
	initialLoader.hidden = false;
	initialLoader.classList.remove("has-error");
	initialLoaderRetry.classList.add("hidden");
	initialLoaderMessage.textContent = "";
	document.body.setAttribute("aria-busy", "true");
	try {
		await loadCloudPhotos();
		await loadDefaultCategorySettings();
		const firstCategory = document.querySelector(".category-nav .category-button")?.dataset.category || "freestyle";
		const activeCategory = await getActiveDefaultCategory(firstCategory);
		await renderCategory(activeCategory);
		const firstHeroGroup = heroTrack.querySelector(".hero-slide-group");
		const initialImages = [
			galleryTrack.querySelector(".photo-card.is-current .photo-placeholder"),
			...(firstHeroGroup?.querySelectorAll(".hero-slide") || [])
		].filter(Boolean);
		await Promise.all(initialImages.map(waitForImageLoad));
		initialLoader.hidden = true;
		document.body.removeAttribute("aria-busy");
	} catch (error) {
		console.error("No se pudo iniciar la galería.", error);
		initialLoader.classList.add("has-error");
		initialLoaderMessage.textContent = "No se pudo cargar la galería. Comprueba tu conexión e inténtalo de nuevo.";
		initialLoaderRetry.classList.remove("hidden");
		document.body.removeAttribute("aria-busy");
	}
}

initialLoaderRetry.addEventListener("click", bootGallery);

categoryButtons.forEach((button) => {
	button.addEventListener("click", () => {
		renderCategory(button.dataset.category);
	});
});

adminToggle.addEventListener("click", () => {
	adminPanel.classList.add("open");
	adminPanel.setAttribute("aria-hidden", "false");
	document.body.classList.add("admin-open");
	adminCloseButton.focus();
});

adminCloseButton.addEventListener("click", closeAdminPanel);
adminTabButtons.forEach((button) => {
	button.addEventListener("click", () => setAdminView(button.dataset.adminTab));
	button.addEventListener("keydown", (event) => {
		const currentIndex = [...adminTabButtons].indexOf(button);
		let nextIndex;
		if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % adminTabButtons.length;
		else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + adminTabButtons.length) % adminTabButtons.length;
		else if (event.key === "Home") nextIndex = 0;
		else if (event.key === "End") nextIndex = adminTabButtons.length - 1;
		else return;
		event.preventDefault();
		const nextTab = adminTabButtons[nextIndex];
		nextTab.focus();
		setAdminView(nextTab.dataset.adminTab);
	});
});

loginForm.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (!supabaseClient) return;
	adminStatus.textContent = "Iniciando sesión...";
	const { error } = await supabaseClient.auth.signInWithPassword({
		email: document.querySelector("#login-email").value,
		password: document.querySelector("#login-password").value
	});
	if (error) {
		adminStatus.textContent = error.message;
		return;
	}
	const { data: isAdmin, error: adminCheckError } = await supabaseClient.rpc("is_gallery_admin");
	if (adminCheckError || !isAdmin) {
		const { error: signOutError } = await supabaseClient.auth.signOut();
		if (adminCheckError) {
			adminStatus.textContent = `No se pudieron verificar los permisos de administrador: ${adminCheckError.message}${signOutError ? ` No se pudo cerrar la sesión: ${signOutError.message}` : ""}`;
		} else {
			adminStatus.textContent = `La contraseña es correcta, pero esta cuenta no tiene permisos de administrador. En Supabase, ejecuta el bloque de autorización de administrador de supabase-setup.sql usando el mismo correo de esta cuenta. Primero, la cuenta debe existir en Authentication > Users. Después, vuelve a iniciar sesión.${signOutError ? ` No se pudo cerrar la sesión: ${signOutError.message}` : ""}`;
		}
		return;
	}
	loginForm.classList.add("hidden");
	adminDashboard.classList.remove("hidden");
	uploadForm.classList.remove("hidden");
	editForm.classList.remove("hidden");
	adminLogoutButton.classList.remove("hidden");
	setAdminView("overview");
	adminStatus.textContent = "Sesión iniciada.";
	await loadAdminStatistics();
});

statisticsRefresh.addEventListener("click", loadAdminStatistics);
convertExistingPhotosButton.addEventListener("click", optimizeExistingPhotos);
mergeCategoryButton.addEventListener("click", mergeCategories);
mergeSourceSelect.addEventListener("change", renderMergeCategoryOptions);
mergeTargetSelect.addEventListener("change", renderMergeCategoryOptions);
presentationCategorySelect.addEventListener("change", renderCategoryPresentationForm);
rotateDefaultCategoryToggle.addEventListener("change", renderDefaultCategoryRotationHelp);
saveDefaultCategoryButton.addEventListener("click", saveDefaultCategorySettings);
presentationLogoFile.addEventListener("change", () => {
	const file = presentationLogoFile.files[0];
	if (!file) {
		renderCategoryPresentationForm();
		return;
	}
	if (!file.type.startsWith("image/")) {
		adminStatus.textContent = "El archivo del logo debe ser una imagen.";
		presentationLogoFile.value = "";
		return;
	}
	removeCurrentPresentationLogo = false;
	if (presentationLogoPreviewUrl) URL.revokeObjectURL(presentationLogoPreviewUrl);
	presentationLogoPreviewUrl = URL.createObjectURL(file);
	presentationLogoPreviewImage.src = presentationLogoPreviewUrl;
	presentationLogoPreviewImage.alt = `Vista previa del logo ${file.name}`;
	presentationLogoPreviewImage.hidden = false;
	presentationLogoPreviewMessage.hidden = true;
	removePresentationLogoButton.hidden = true;
});
removePresentationLogoButton.addEventListener("click", () => {
	removeCurrentPresentationLogo = true;
	presentationLogoFile.value = "";
	releasePresentationLogoPreview();
	presentationLogoPreviewMessage.textContent = "El logo se quitará al guardar; se mostrará el título.";
	removePresentationLogoButton.hidden = true;
});
savePresentationButton.addEventListener("click", saveCategoryPresentation);
document.querySelector("#save-all-changes").addEventListener("click", saveAllAdminChanges);

editCategorySelect.addEventListener("change", renderPhotoManager);
editForm.addEventListener("submit", (event) => event.preventDefault());

uploadForm.addEventListener("submit", async (event) => {
	event.preventDefault();
	const files = [...document.querySelector("#upload-files").files];
	const newCategoryName = document.querySelector("#new-category-name").value.trim();
	const categoryName = newCategoryName || document.querySelector("#upload-category").selectedOptions[0].textContent;
	const category = newCategoryName ? categoryKeyFromName(newCategoryName) : document.querySelector("#upload-category").value;
	if (!supabaseClient || !files.length) return;
	if (!cameraMetadataAvailable) {
		adminStatus.textContent = "Ejecuta primero el archivo supabase-setup.sql actualizado para guardar el modelo de cámara.";
		return;
	}
	if (!category) {
		adminStatus.textContent = "Escribe un nombre válido para la temática.";
		return;
	}
	adminStatus.textContent = "Leyendo datos EXIF...";
	await Promise.all(files.map((file, index) => {
		let details = selectedFileDetails.get(index);
		if (!details) {
			details = {
				displayName: file.name,
				instagram: "",
				cameraModel: "",
				cameraExifStatus: "Leyendo EXIF..."
			};
			selectedFileDetails.set(index, details);
		}
		return readSelectedCameraModel(file, index, details);
	}));
	addCategoryToControls(category, categoryName);
	adminStatus.textContent = "Convirtiendo fotos a WebP y subiendo...";

	try {
		const { data: existingPhotos, error: existingError } = await supabaseClient
			.from("photos")
			.select("file_name, sort_order, category_order")
			.eq("category", category);
		if (existingError) throw existingError;
		const existingNames = new Set((existingPhotos || []).map((photo) => photo.file_name.toLowerCase()));
		let nextSortOrder = Math.max(-1, ...(existingPhotos || []).map((photo) => Number(photo.sort_order ?? -1))) + 1;
		let categoryOrder = existingPhotos?.length ? Number(existingPhotos[0].category_order) : null;
		const categorySettings = cloudPhotos.find((photo) => photo.category === category);
		if (categoryOrder === null) {
			const { data: lastCategory, error: categoryOrderError } = await supabaseClient
				.from("photos")
				.select("category_order")
				.order("category_order", { ascending: false })
				.limit(1);
			if (categoryOrderError) throw categoryOrderError;
			categoryOrder = Number(lastCategory?.[0]?.category_order ?? -1) + 1;
		}
		const selectedNames = new Set();
		const duplicateNames = files.filter((file) => {
			const name = file.name.toLowerCase();
			if (existingNames.has(name) || selectedNames.has(name)) return true;
			selectedNames.add(name);
			return false;
		});
		if (duplicateNames.length) {
			adminStatus.textContent = `No se subieron duplicados: ${duplicateNames.map((file) => file.name).join(", ")}`;
			return;
		}
		for (const [index, file] of files.entries()) {
			const details = selectedFileDetails.get(index) || { displayName: file.name, cameraModel: "", instagram: "" };
			const displayName = details.displayName.trim() || file.name;
			const instagram = instagramUrl(details.instagram);
			const webpFile = await convertImageToWebP(file);
			const safeName = webpFile.name.toLowerCase().replace(/[^a-z0-9._-]/g, "-");
			const storagePath = `${category}/${Date.now()}-${index}-${safeName}`;
			const { error: uploadError } = await supabaseClient.storage.from("gallery").upload(storagePath, webpFile, {
				upsert: false,
				cacheControl: "31536000",
				contentType: "image/webp"
			});
			if (uploadError) throw uploadError;
			const photoRecord = {
				category,
				category_name: categoryName,
				display_name: displayName,
				camera_model: details.cameraModel.trim() || null,
				instagram_url: instagram || null,
				file_name: file.name,
				storage_path: storagePath,
				sort_order: nextSortOrder,
				category_order: categoryOrder
			};
			if (categoryPresentationAvailable) {
				photoRecord.category_title = categorySettings?.category_title || null;
				photoRecord.category_logo_path = categorySettings?.category_logo_path || null;
			}
			const { error: insertError } = await supabaseClient.from("photos").insert(photoRecord);
			if (insertError) throw insertError;
			existingNames.add(file.name.toLowerCase());
			nextSortOrder += 1;
		}
		editCategorySelect.value = category;
		await loadCloudPhotos();
		renderCategory(currentCategory);
		uploadForm.reset();
		selectedFileDetails.clear();
		selectedFilePage = 0;
		renderSelectedFiles();
		adminStatus.textContent = `${files.length} foto(s) subida(s).`;
	} catch (error) {
		adminStatus.textContent = error.message;
	}
});

adminLogoutButton.addEventListener("click", async () => {
	await supabaseClient?.auth.signOut();
	adminDashboard.classList.add("hidden");
	uploadForm.classList.add("hidden");
	editForm.classList.add("hidden");
	loginForm.classList.remove("hidden");
	adminLogoutButton.classList.add("hidden");
	setAdminView("overview");
	adminStatus.textContent = "Sesión cerrada.";
});

setInterval(() => {
	if (!heroGroups.length) return;
	currentHeroSlide += 1;
	moveHeroCarousel();

	if (currentHeroSlide === heroGroups.length) {
		setTimeout(() => {
			currentHeroSlide = 0;
			moveHeroCarousel(false);
		}, 800);
	}
}, 3000);

setInterval(() => {
	const category = categories[currentCategory];
	if (!category || category.photos.length < 2) return;
	currentBackgroundPhoto = (currentBackgroundPhoto + 1) % category.photos.length;
	updateCategoryBackground();
}, 8000);

window.addEventListener("resize", () => {
	const nextPortraitLimit = window.matchMedia("(max-width: 700px)").matches ? 2 : 3;
	if (nextPortraitLimit !== heroPortraitLimit) {
		heroPortraitLimit = nextPortraitLimit;
		renderCategory(currentCategory);
		return;
	}
	moveHeroCarousel(false);
});
bootGallery();
