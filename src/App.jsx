import { useEffect, useMemo, useRef, useState } from 'react';
import {
  isFirebaseConfigured,
  loadCloudState,
  loginUser,
  logoutUser,
  registerUser,
  saveCloudState,
  subscribeToAuthState,
} from './firebase';

const STORAGE_KEY = 'mein-wald-forstbetrieb';
const USER_STORAGE_PREFIX = 'mein-wald-forstbetrieb-user';
const BEV_API_BASE_URL = 'https://kataster.bev.gv.at/api';
const MAPLIBRE_SCRIPT_URL = '/vendor/maplibre-gl.js';
const MAPLIBRE_CSS_URL = '/vendor/maplibre-gl.css';
const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const BORKENKAEFER_MONITORING_URL = 'https://www.borkenkaefer.at/';
const BFW_BORKENKAEFER_INFO_URL = 'https://www.bfw.gv.at/borkenkaefer-information-monitoring/';
const PHENIPS_INFO_URL = 'https://www.bmluk.gv.at/im-fokus/forschung/projekte-und-berichte/wald/phenips-plus.html';
const BEV_KATASTER_STYLE = {
  glyphs: 'https://kataster.bev.gv.at/styles_kataster/fonts/{fontstack}/{range}.pbf',
  layers: [
    {
      id: 'background',
      paint: {
        'background-color': '#edf0e7',
      },
      type: 'background',
    },
    {
      id: 'Basiskarte',
      source: 'osm',
      type: 'raster',
    },
    {
      id: 'Grundstücke - Flächen',
      minzoom: 14,
      paint: {
        'fill-color': 'rgba(255, 255, 255, 0)',
      },
      source: 'kataster',
      'source-layer': 'gst',
      type: 'fill',
    },
    {
      filter: ['==', 'rstatus', 'E'],
      id: 'Grundstücke (Grundsteuerkataster)',
      minzoom: 14,
      paint: {
        'line-color': '#6f756b',
        'line-width': 0.7,
      },
      source: 'kataster',
      'source-layer': 'gst',
      type: 'line',
    },
    {
      filter: ['==', 'rstatus', 'G'],
      id: 'Grundstücke (Grenzkataster)',
      minzoom: 14,
      paint: {
        'line-color': '#111a14',
        'line-width': 1.2,
      },
      source: 'kataster',
      'source-layer': 'gst',
      type: 'line',
    },
    {
      id: 'Katastralgemeinde',
      paint: {
        'line-color': '#b7791f',
        'line-width': 1.4,
      },
      source: 'kataster',
      'source-layer': 'kg',
      type: 'line',
    },
    {
      id: 'KG-Name',
      layout: {
        'text-field': '{kg}',
        'text-font': ['Roboto Bold'],
        'text-size': 14,
      },
      maxzoom: 16,
      minzoom: 11,
      paint: {
        'text-color': '#b7791f',
        'text-halo-color': '#ffffff',
        'text-halo-width': 0.8,
      },
      source: 'kataster',
      'source-layer': 'kg',
      type: 'symbol',
    },
    {
      filter: ['==', 'rstatus', 'G'],
      id: 'Grundstücksnummern (Grenzkataster)',
      layout: {
        'text-field': '{gnr}',
        'text-font': ['Roboto Bold'],
        'text-size': 10,
      },
      minzoom: 16,
      paint: {
        'text-color': '#111a14',
        'text-halo-color': '#ffffff',
        'text-halo-width': 0.8,
      },
      source: 'kataster',
      'source-layer': 'gnr',
      type: 'symbol',
    },
    {
      filter: ['==', 'rstatus', 'E'],
      id: 'Grundstücksnummern (Grundsteuerkataster)',
      layout: {
        'text-field': '{gnr}',
        'text-font': ['Roboto Bold'],
        'text-size': 9,
      },
      minzoom: 16,
      paint: {
        'text-color': '#6f756b',
        'text-halo-color': '#ffffff',
        'text-halo-width': 0.8,
      },
      source: 'kataster',
      'source-layer': 'gnr',
      type: 'symbol',
    },
  ],
  sources: {
    osm: {
      attribution: '© OpenStreetMap contributors',
      tileSize: 256,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      type: 'raster',
    },
    kataster: {
      maxzoom: 16,
      minzoom: 0,
      tiles: ['https://kataster.bev.gv.at/tiles/kataster/{z}/{x}/{y}.pbf'],
      type: 'vector',
    },
  },
  version: 8,
};
const KATASTER_CLICK_LAYERS = [
  'Grundstücke - Flächen',
  'Grundstücksnummern (Grenzkataster)',
  'Grundstücksnummern (Grundsteuerkataster)',
];

const treeSpecies = [
  { id: 'fichte', label: 'Fichte', increment: 8, stock: 330 },
  { id: 'laerche', label: 'Lärche', increment: 6, stock: 280 },
  { id: 'kiefer', label: 'Kiefer', increment: 5, stock: 240 },
  { id: 'tanne', label: 'Tanne', increment: 7, stock: 300 },
  { id: 'douglasie', label: 'Douglasie', increment: 9, stock: 340 },
  { id: 'buche', label: 'Buche', increment: 6, stock: 270 },
  { id: 'eiche', label: 'Eiche', increment: 5, stock: 250 },
  { id: 'ahorn', label: 'Ahorn', increment: 6, stock: 260 },
];

const timberPriceDefaults = {
  fichteBlochholz: 125,
  fichteBraunbloch: 95,
  fichteKleinbloch: 105,
  laercheBlochholz: 140,
  kieferBlochholz: 85,
  douglasieBlochholz: 115,
  ahornBlochholz: 95,
  industrieholz: 80,
  brennholzWeich: 78,
  brennholzHart: 115,
  hackgut: 105,
};

const timberAssortmentLabels = {
  fichteBlochholz: 'Fichte Blochholz',
  fichteBraunbloch: 'Fichte Braunbloch',
  fichteKleinbloch: 'Fichte Kleinbloch',
  laercheBlochholz: 'Lärche Blochholz',
  kieferBlochholz: 'Kiefer Blochholz',
  douglasieBlochholz: 'Douglasie Blochholz',
  ahornBlochholz: 'Ahorn Blochholz',
  industrieholz: 'Industrieholz',
  brennholzWeich: 'Brennholz weich',
  brennholzHart: 'Brennholz hart',
  hackgut: 'Hackgut',
};

const sawmillAssortmentMatchers = [
  { id: 'fichteBraunbloch', terms: ['fichte braunbloch', 'braunbloch', 'fi bb'] },
  { id: 'fichteKleinbloch', terms: ['fichte kleinbloch', 'kleinbloch', 'fi kb'] },
  { id: 'fichteBlochholz', terms: ['fichte blochholz', 'fi bloch', 'fichte', 'blochholz'] },
  { id: 'laercheBlochholz', terms: ['lärche', 'laerche', 'lä bloch', 'lae bloch'] },
  { id: 'kieferBlochholz', terms: ['kiefer', 'ki bloch'] },
  { id: 'douglasieBlochholz', terms: ['douglasie', 'douglasie blochholz', 'doug', 'dg bloch'] },
  { id: 'ahornBlochholz', terms: ['ahorn', 'bergahorn', 'ah bloch'] },
  { id: 'industrieholz', terms: ['industrieholz', 'industrie', 'faserholz', 'papierholz'] },
  { id: 'brennholzHart', terms: ['brennholz hart', 'hartholz', 'bh hart'] },
  { id: 'brennholzWeich', terms: ['brennholz weich', 'weichholz', 'bh weich', 'brennholz'] },
  { id: 'hackgut', terms: ['hackgut', 'hackholz', 'hackschnitzel'] },
];

const workCostDefaults = {
  aufforstungFichte: 1.7,
  aufforstungTanne: 3.1,
  aufforstungLaubholz: 3.5,
  aufforstungLaerche: 2.5,
  verbissSchutz: 5.4,
  kulturpflegeHa: 850,
  jungbestandspflegeHa: 1200,
  durchforstungHa: 1600,
  forststrasseLfm: 55,
};

const defaultState = {
  parcels: [
    {
      id: 'parcel-1',
      name: 'Musterparzelle Südhang',
      cadastralMunicipality: 'Wolfsberg',
      cadastralMunicipalityNumber: '77220',
      plotNumber: '123/4',
      areaHa: '4.20',
      altitude: '760',
      slope: '28',
      access: 'Forststraße LKW-befahrbar',
      protection: 'Keine Schutzwald-Ausweisung eingetragen',
      siteType: 'montaner Fichten-Tannen-Buchen-Standort',
      mainSpecies: 'Fichte',
      notes: 'Beispieldaten ersetzen; Grundstücksnummer laut Grundbuch/Kataster prüfen.',
    },
  ],
  stands: [
    {
      id: 'stand-1',
      parcelId: 'parcel-1',
      name: 'Bestand 1',
      areaHa: '4.20',
      mainSpecies: 'fichte',
      speciesMix: 'Fichte 70 %, Tanne 15 %, Buche 15 %',
      age: '55',
      stockPerHa: '330',
      incrementPerHa: '8',
      risk: 'mittel',
      note: 'Regelmäßige Kontrolle auf Borkenkäfer und Sturmwurf.',
    },
  ],
  tasks: [
    {
      id: 'task-1',
      title: 'Borkenkäfer-Kontrollgang',
      type: 'Forstschutz',
      parcelId: 'parcel-1',
      dueDate: '2026-05-15',
      priority: 'hoch',
      status: 'offen',
      areaHa: '4.20',
      quantity: '1',
      unit: 'Kontrollgang',
      plannedCost: '0',
      note: 'Fichtenränder, Käferlöcher, Bohrmehl und Kronenverfärbung prüfen.',
    },
  ],
  harvests: [],
  financeDocuments: [],
  weatherSettings: {
    locationName: 'Wolfsberg / Kärnten',
    latitude: '46.84',
    longitude: '14.844',
    warningLevel: 'mittel',
  },
  transactions: [],
  timberPrices: timberPriceDefaults,
  workCosts: workCostDefaults,
};

const euroFormatter = new Intl.NumberFormat('de-AT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('de-AT', {
  maximumFractionDigits: 2,
});

function parseNumber(value) {
  return Number.parseFloat(String(value || '0').replace(',', '.')) || 0;
}

function parseLocaleNumber(value) {
  const normalizedValue = String(value || '')
    .replace(/\s/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.')
    .replace(/[^\d.-]/g, '');

  return Number.parseFloat(normalizedValue) || 0;
}

function formatNumber(value) {
  return numberFormatter.format(value);
}

function formatDecimalInput(value, maximumFractionDigits = 4) {
  if (!Number.isFinite(value)) {
    return '';
  }

  return String(Number(value.toFixed(maximumFractionDigits)));
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function loadExternalScript(src) {
  const existingScript = document.querySelector(`script[src="${src}"]`);

  if (existingScript) {
    return new Promise((resolve, reject) => {
      if (existingScript.dataset.loaded === 'true') {
        resolve();
        return;
      }

      existingScript.addEventListener('load', resolve, { once: true });
      existingScript.addEventListener('error', reject, { once: true });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');

    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

function loadExternalStylesheet(href) {
  if (document.querySelector(`link[href="${href}"]`)) {
    return;
  }

  const link = document.createElement('link');

  link.href = href;
  link.rel = 'stylesheet';
  document.head.appendChild(link);
}

async function extractTextFromPdfFile(file) {
  const importPdfJs = new Function('return import("/vendor/pdf.mjs")');
  const pdfjsLib = await importPdfJs();
  const pdfData = await file.arrayBuffer();

  pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.mjs';

  const pdf = await pdfjsLib.getDocument({ data: pdfData }).promise;
  const pageTexts = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item) => item.str).join(' ');

    pageTexts.push(pageText);
  }

  return pageTexts.join('\n');
}

function normalizeState(savedState) {
  return savedState
    ? {
        ...defaultState,
        ...savedState,
        financeDocuments: savedState.financeDocuments || [],
        weatherSettings: { ...defaultState.weatherSettings, ...(savedState.weatherSettings || {}) },
        timberPrices: { ...timberPriceDefaults, ...(savedState.timberPrices || {}) },
        workCosts: { ...workCostDefaults, ...(savedState.workCosts || {}) },
      }
    : defaultState;
}

function getUserStorageKey(userId) {
  return userId ? `${USER_STORAGE_PREFIX}-${userId}` : STORAGE_KEY;
}

function loadState(storageKey = STORAGE_KEY) {
  try {
    const savedState = JSON.parse(localStorage.getItem(storageKey) || 'null');

    return normalizeState(savedState);
  } catch {
    return defaultState;
  }
}

function saveState(nextState, storageKey = STORAGE_KEY) {
  localStorage.setItem(storageKey, JSON.stringify(nextState));
}

function getParcelName(parcels, parcelId) {
  return parcels.find((parcel) => parcel.id === parcelId)?.name || 'Nicht zugeordnet';
}

function normalizeDecimal(value) {
  return String(value || '').trim().replace(',', '.');
}

function normalizeImportValue(value) {
  const trimmedValue = String(value || '').trim();
  const withoutFormulaPrefix = trimmedValue.startsWith('=') ? trimmedValue.slice(1).trim() : trimmedValue;

  if (
    (withoutFormulaPrefix.startsWith('"') && withoutFormulaPrefix.endsWith('"')) ||
    (withoutFormulaPrefix.startsWith("'") && withoutFormulaPrefix.endsWith("'"))
  ) {
    return withoutFormulaPrefix.slice(1, -1).trim();
  }

  return withoutFormulaPrefix;
}

function normalizeParcelKey(cadastralMunicipalityNumber, plotNumber) {
  return `${normalizeImportValue(cadastralMunicipalityNumber)}::${normalizeImportValue(
    plotNumber,
  ).toLowerCase()}`;
}

function isSkippableImportLine(line) {
  const normalizedLine = line.trim().toLowerCase();

  return (
    !normalizedLine ||
    normalizedLine.startsWith('#') ||
    normalizedLine.startsWith('//')
  );
}

function normalizeHeaderValue(value) {
  return normalizeImportValue(value)
    .toLowerCase()
    .replaceAll('.', '')
    .replaceAll('-', ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getColumnIndex(headers, aliases) {
  return headers.findIndex((header) => aliases.includes(header));
}

function getImportHeaderMap(columns) {
  const headers = columns.map(normalizeHeaderValue);
  const cadastralMunicipalityNumberIndex = getColumnIndex(headers, [
    'kg nummer',
    'katastralgemeindenummer',
    'katastralgemeinde nummer',
  ]);
  const plotNumberIndex = getColumnIndex(headers, [
    'gst nr',
    'gst nummer',
    'grundstück',
    'grundstücksnummer',
    'grundstueck',
    'grundstuecksnummer',
  ]);
  const hasKnownHeader =
    cadastralMunicipalityNumberIndex >= 0 ||
    plotNumberIndex >= 0 ||
    headers.includes('gemeindekennzahl') ||
    headers.includes('kg name');

  if (!hasKnownHeader) {
    return null;
  }

  return {
    areaHaIndex: getColumnIndex(headers, ['fläche', 'fläche ha', 'flaeche', 'flaeche ha']),
    cadastralMunicipalityIndex: getColumnIndex(headers, [
      'kg',
      'kg name',
      'kg name',
      'katastralgemeinde',
      'katastralgemeindename',
    ]),
    cadastralMunicipalityNumberIndex,
    nameIndex: getColumnIndex(headers, ['bezeichnung', 'name', 'grundstücksname', 'grundstuecksname']),
    plotNumberIndex,
  };
}

function getColumnValue(columns, index) {
  return index >= 0 ? normalizeImportValue(columns[index]) : '';
}

function isValidCadastralMunicipalityNumber(value) {
  return /^\d{5}$/.test(String(value || '').trim());
}

function isValidPlotNumber(value) {
  return /^\d+[A-Za-z]?(\/\d+[A-Za-z]?)?$/.test(String(value || '').trim());
}

function mergeSplitDecimalArea(columns) {
  const hasNamedMunicipalityDecimal =
    columns.length >= 6 &&
    isValidCadastralMunicipalityNumber(columns[0]) &&
    isValidPlotNumber(columns[2]) &&
    /^\d+$/.test(columns[3]) &&
    /^\d+$/.test(columns[4]);

  if (hasNamedMunicipalityDecimal) {
    return [
      columns[0],
      columns[1],
      columns[2],
      `${columns[3]},${columns[4]}`,
      ...columns.slice(5),
    ];
  }

  const hasMinimalDecimal =
    columns.length >= 5 &&
    isValidCadastralMunicipalityNumber(columns[0]) &&
    isValidPlotNumber(columns[1]) &&
    /^\d+$/.test(columns[2]) &&
    /^\d+$/.test(columns[3]);

  if (hasMinimalDecimal) {
    return [columns[0], columns[1], `${columns[2]},${columns[3]}`, ...columns.slice(4)];
  }

  return columns;
}

function splitImportLine(line) {
  const trimmedLine = line.trim();

  if (trimmedLine.includes(';')) {
    return trimmedLine.split(';').map((part) => part.trim());
  }

  if (trimmedLine.includes('\t')) {
    return trimmedLine.split('\t').map((part) => part.trim());
  }

  if ((trimmedLine.match(/,/g) || []).length >= 3) {
    return mergeSplitDecimalArea(trimmedLine.split(',').map((part) => part.trim()));
  }

  return trimmedLine.split(/\s+/).map((part) => part.trim());
}

function parseParcelImportRows(importText, existingParcels = []) {
  const lines = importText.split(/\r?\n/).map((line) => line.trim());
  const existingKeys = new Set(
    existingParcels
      .filter((parcel) => parcel.cadastralMunicipalityNumber && parcel.plotNumber)
      .map((parcel) =>
        normalizeParcelKey(parcel.cadastralMunicipalityNumber, parcel.plotNumber),
      ),
  );
  const importedKeys = new Set();
  const parcels = [];
  const errors = [];
  const skipped = [];
  let headerMap = null;
  let missingPlotColumnReported = false;

  lines.forEach((line, index) => {
    if (isSkippableImportLine(line)) {
      return;
    }

    const columns = splitImportLine(line);
    const nextHeaderMap = getImportHeaderMap(columns);

    if (nextHeaderMap) {
      headerMap = nextHeaderMap;
      return;
    }

    if (headerMap?.plotNumberIndex === -1) {
      if (!missingPlotColumnReported) {
        errors.push(
          'Die Datei enthält KG-Stammdaten, aber keine Spalte für Grundstücksnummern. Ergänze eine Spalte Grundstücksnummer und optional Fläche ha.',
        );
        missingPlotColumnReported = true;
      }
      return;
    }

    const hasHeaderMap = Boolean(headerMap);
    const hasNamedMunicipality = !hasHeaderMap && columns.length >= 5;
    const cadastralMunicipalityNumber = hasHeaderMap
      ? getColumnValue(columns, headerMap.cadastralMunicipalityNumberIndex)
      : normalizeImportValue(columns[0]);
    const cadastralMunicipality = hasHeaderMap
      ? getColumnValue(columns, headerMap.cadastralMunicipalityIndex)
      : hasNamedMunicipality
        ? normalizeImportValue(columns[1])
        : '';
    const plotNumber = hasHeaderMap
      ? getColumnValue(columns, headerMap.plotNumberIndex)
      : normalizeImportValue(hasNamedMunicipality ? columns[2] : columns[1]);
    const areaHa = normalizeDecimal(
      hasHeaderMap
        ? getColumnValue(columns, headerMap.areaHaIndex)
        : hasNamedMunicipality
          ? columns[3]
          : columns[2],
    );
    const name = hasHeaderMap
      ? getColumnValue(columns, headerMap.nameIndex)
      : hasNamedMunicipality
        ? columns.slice(4).map(normalizeImportValue).join(' ')
        : columns.slice(3).map(normalizeImportValue).join(' ');
    const parcelKey = normalizeParcelKey(cadastralMunicipalityNumber, plotNumber);

    if (!isValidCadastralMunicipalityNumber(cadastralMunicipalityNumber)) {
      errors.push(`Zeile ${index + 1}: KG-Nummer muss 5-stellig sein.`);
      return;
    }

    if (!isValidPlotNumber(plotNumber)) {
      errors.push(`Zeile ${index + 1}: Grundstücksnummer ist ungültig.`);
      return;
    }

    if (areaHa && parseNumber(areaHa) <= 0) {
      errors.push(`Zeile ${index + 1}: Fläche muss größer als 0 sein.`);
      return;
    }

    if (existingKeys.has(parcelKey)) {
      skipped.push(`Zeile ${index + 1}: Grundstück ${plotNumber} ist bereits vorhanden.`);
      return;
    }

    if (importedKeys.has(parcelKey)) {
      skipped.push(`Zeile ${index + 1}: Grundstück ${plotNumber} kommt im Import doppelt vor.`);
      return;
    }

    importedKeys.add(parcelKey);

    parcels.push({
      id: createId('parcel'),
      name: normalizeImportValue(name) || `Gst. ${plotNumber}`,
      cadastralMunicipality,
      cadastralMunicipalityNumber,
      plotNumber,
      areaHa,
      altitude: '',
      slope: '',
      access: 'Erschließung prüfen',
      protection: 'keine Angabe',
      siteType: 'Standort prüfen',
      mainSpecies: 'Fichte',
      notes: 'Importiert über Katastral-/Grundstücksnummer.',
    });
  });

  return { errors, parcels, skipped };
}

function getFeatureProperty(properties, names) {
  const entry = Object.entries(properties || {}).find(([key]) =>
    names.includes(key.toLowerCase()),
  );

  return entry ? normalizeImportValue(entry[1]) : '';
}

function getFeatureParcelReference(feature) {
  const properties = feature?.properties || {};
  const kgValue = getFeatureProperty(properties, ['kg']);
  const cadastralMunicipalityNumber = getFeatureProperty(properties, [
    'kg_nr',
    'kgnr',
    'kgnummer',
  ]) || (isValidCadastralMunicipalityNumber(kgValue) ? kgValue : '');
  const plotNumber = getFeatureProperty(properties, ['gnr', 'gst', 'gstnr', 'grundstuecksnummer']);

  return {
    cadastralMunicipalityNumber,
    featureId: feature?.id,
    plotNumber,
    sourceLayer: feature?.sourceLayer,
  };
}

function calculateAreaHaFromParcelDetails(details) {
  const properties = details?.properties || {};
  const directArea = parseNumber(properties.flaeche || properties.fl || properties.area);
  const usageArea = Array.isArray(properties.nutzungen)
    ? properties.nutzungen.reduce((sum, usage) => sum + parseNumber(usage.fl), 0)
    : 0;
  const areaSquareMeters = directArea > 0 ? directArea : usageArea;

  return areaSquareMeters > 0 ? formatDecimalInput(areaSquareMeters / 10000) : '';
}

function createParcelFromKatasterDetails(details, fallbackReference = {}) {
  const properties = details?.properties || {};
  const kgValue = normalizeImportValue(properties.kg);
  const plotNumber = normalizeImportValue(
    properties.gnr || properties.gst || fallbackReference.plotNumber,
  );
  const cadastralMunicipalityNumber = normalizeImportValue(
    properties.kg_nr ||
      properties.kgnr ||
      (isValidCadastralMunicipalityNumber(kgValue) ? kgValue : '') ||
      fallbackReference.cadastralMunicipalityNumber,
  );
  const cadastralMunicipality = normalizeImportValue(
    properties.kgname ||
      properties.kg_name ||
      (!isValidCadastralMunicipalityNumber(kgValue) ? kgValue : ''),
  );
  const areaHa = calculateAreaHaFromParcelDetails(details);

  return {
    id: createId('parcel'),
    name: `Gst. ${plotNumber}`,
    cadastralMunicipality,
    cadastralMunicipalityNumber,
    plotNumber,
    areaHa,
    altitude: '',
    slope: '',
    access: 'Erschließung prüfen',
    protection: properties.rstatus === 'G' ? 'Grenzkataster' : 'Grundsteuerkataster / prüfen',
    siteType: 'Standort prüfen',
    mainSpecies: 'Fichte',
    notes: 'Über BEV-Katasterkarte ausgewählt.',
  };
}

function normalizeSpeciesId(value) {
  const normalizedValue = normalizeImportValue(value).toLowerCase();
  const species = treeSpecies.find(
    (entry) =>
      entry.id === normalizedValue ||
      entry.label.toLowerCase() === normalizedValue ||
      normalizedValue.includes(entry.label.toLowerCase()),
  );

  return species?.id || 'fichte';
}

function getSpeciesDefaults(speciesId) {
  return treeSpecies.find((species) => species.id === speciesId) || treeSpecies[0];
}

function createDefaultSpeciesComposition(mainSpecies = 'Fichte') {
  const mainSpeciesId = normalizeSpeciesId(mainSpecies);

  return treeSpecies.map((species) => ({
    age: '',
    incrementPerHa: String(species.increment),
    share: species.id === mainSpeciesId ? '100' : '0',
    speciesId: species.id,
    stockPerHa: String(species.stock),
  }));
}

function normalizeSpeciesComposition(stand) {
  const savedComposition = Array.isArray(stand.speciesComposition)
    ? stand.speciesComposition
    : [];
  const fallbackComposition = createDefaultSpeciesComposition(stand.mainSpecies);

  return treeSpecies.map((species) => {
    const savedEntry = savedComposition.find((entry) => entry.speciesId === species.id);
    const fallbackEntry = fallbackComposition.find((entry) => entry.speciesId === species.id);

    return {
      age: savedEntry?.age ?? (species.id === stand.mainSpecies ? stand.age || '' : ''),
      incrementPerHa: savedEntry?.incrementPerHa ?? String(species.increment),
      share: savedEntry?.share ?? fallbackEntry?.share ?? '0',
      speciesId: species.id,
      stockPerHa: savedEntry?.stockPerHa ?? String(species.stock),
    };
  });
}

function getAgeIncrementFactor(age) {
  const numericAge = parseNumber(age);

  if (numericAge <= 0) {
    return 1;
  }

  if (numericAge < 20) {
    return 0.45;
  }

  if (numericAge < 40) {
    return 0.8;
  }

  if (numericAge <= 80) {
    return 1;
  }

  if (numericAge <= 120) {
    return 0.75;
  }

  return 0.5;
}

function calculateSpeciesGrowthRows(stand) {
  const areaHa = parseNumber(stand.areaHa);

  return normalizeSpeciesComposition(stand).map((entry) => {
    const species = getSpeciesDefaults(entry.speciesId);
    const share = parseNumber(entry.share);
    const speciesAreaHa = areaHa * (share / 100);
    const incrementPerHa = parseNumber(entry.incrementPerHa || species.increment);
    const stockPerHa = parseNumber(entry.stockPerHa || species.stock);
    const ageFactor = getAgeIncrementFactor(entry.age);

    return {
      ...entry,
      ageFactor,
      incrementFm: speciesAreaHa * incrementPerHa * ageFactor,
      share,
      species,
      speciesAreaHa,
      stockFm: speciesAreaHa * stockPerHa,
    };
  });
}

function calculateStandStock(stand) {
  return calculateSpeciesGrowthRows(stand).reduce((sum, row) => sum + row.stockFm, 0);
}

function calculateHarvestVolumeForParcel(harvests = [], parcelId = '') {
  return harvests
    .filter((harvest) => harvest.parcelId === parcelId)
    .reduce((sum, harvest) => sum + parseNumber(harvest.volumeFm), 0);
}

function calculateCurrentStandStock(stand, harvests = []) {
  return Math.max(0, calculateStandStock(stand) - calculateHarvestVolumeForParcel(harvests, stand.parcelId));
}

function calculateStandIncrement(stand) {
  return calculateSpeciesGrowthRows(stand).reduce((sum, row) => sum + row.incrementFm, 0);
}

function getParcelStandName(parcel) {
  return parcel.name?.trim() ? parcel.name : `Gst. ${parcel.plotNumber || parcel.id}`;
}

function inferStandRisk(parcel) {
  const slope = parseNumber(parcel.slope);

  if (slope >= 35) {
    return 'hoch';
  }

  if (slope >= 20) {
    return 'mittel';
  }

  return 'niedrig';
}

function createStandFromParcel(parcel) {
  const speciesId = normalizeSpeciesId(parcel.mainSpecies);
  const speciesDefaults = getSpeciesDefaults(speciesId);

  return {
    id: createId('stand'),
    parcelId: parcel.id,
    name: getParcelStandName(parcel),
    areaHa: parcel.areaHa || '',
    mainSpecies: speciesId,
    speciesMix: parcel.mainSpecies ? `${getSpeciesDefaults(speciesId).label} 100 %` : '',
    age: '',
    stockPerHa: String(speciesDefaults.stock),
    incrementPerHa: String(speciesDefaults.increment),
    speciesComposition: createDefaultSpeciesComposition(parcel.mainSpecies),
    risk: inferStandRisk(parcel),
    source: 'parcel',
    note: [
      parcel.siteType ? `Standort: ${parcel.siteType}` : '',
      parcel.access ? `Erschließung: ${parcel.access}` : '',
      parcel.protection ? `Schutz/Status: ${parcel.protection}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

function syncStandsWithParcels(state) {
  const parcelIds = new Set(state.parcels.map((parcel) => parcel.id));
  const standsByParcelId = new Set();
  const syncedStands = state.stands
    .filter((stand) => !stand.parcelId || parcelIds.has(stand.parcelId))
    .map((stand) => {
      const parcel = state.parcels.find((currentParcel) => currentParcel.id === stand.parcelId);

      if (!parcel) {
        return stand;
      }

      standsByParcelId.add(parcel.id);

      if (stand.source === 'parcel') {
        const derivedStand = createStandFromParcel(parcel);

        return {
          ...stand,
          areaHa: derivedStand.areaHa,
          incrementPerHa: stand.incrementPerHa || derivedStand.incrementPerHa,
          mainSpecies: stand.mainSpecies || derivedStand.mainSpecies,
          name: derivedStand.name,
          note: derivedStand.note,
          risk: derivedStand.risk,
          speciesComposition: stand.speciesComposition
            ? normalizeSpeciesComposition(stand)
            : derivedStand.speciesComposition,
          speciesMix: stand.speciesMix || derivedStand.speciesMix,
          stockPerHa: stand.stockPerHa || derivedStand.stockPerHa,
        };
      }

      return {
        ...stand,
        areaHa: stand.areaHa || parcel.areaHa || '',
        name: stand.name || getParcelStandName(parcel),
        risk: stand.risk || inferStandRisk(parcel),
        speciesComposition: normalizeSpeciesComposition(stand),
      };
    });
  const missingStands = state.parcels
    .filter((parcel) => !standsByParcelId.has(parcel.id))
    .map(createStandFromParcel);

  return {
    ...state,
    stands: [...syncedStands, ...missingStands],
  };
}

function hasStandSyncChanges(currentState, nextState) {
  return JSON.stringify(currentState.stands) !== JSON.stringify(nextState.stands);
}

async function fetchKatasterParcelDetails(reference) {
  const candidates = [];

  if (reference.cadastralMunicipalityNumber && reference.plotNumber) {
    candidates.push(
      `${BEV_API_BASE_URL}/gst/${encodeURIComponent(reference.cadastralMunicipalityNumber)}/${encodeURIComponent(
        reference.plotNumber,
      )}/`,
    );
  }

  if (reference.featureId && reference.sourceLayer) {
    candidates.push(
      `${BEV_API_BASE_URL}/${encodeURIComponent(reference.sourceLayer)}/${encodeURIComponent(
        reference.featureId,
      )}/`,
    );
  }

  for (const url of candidates) {
    try {
      const response = await fetch(url);

      if (response.ok) {
        return response.json();
      }
    } catch {
      // Try the next BEV endpoint candidate.
    }
  }

  throw new Error('Katasterdaten konnten nicht geladen werden.');
}

function calculateSummary(state) {
  const totalArea = state.parcels.reduce((sum, parcel) => sum + parseNumber(parcel.areaHa), 0);
  const totalStock = state.stands.reduce(
    (sum, stand) => sum + calculateCurrentStandStock(stand, state.harvests),
    0,
  );
  const annualIncrement = state.stands.reduce(
    (sum, stand) => sum + calculateStandIncrement(stand),
    0,
  );
  const sustainableHarvest = annualIncrement * 0.8;
  const openTasks = state.tasks.filter((task) => task.status !== 'erledigt').length;
  const harvestVolume = state.harvests.reduce((sum, harvest) => sum + parseNumber(harvest.volumeFm), 0);
  const income = state.transactions
    .filter((entry) => entry.type === 'income')
    .reduce((sum, entry) => sum + parseNumber(entry.amount), 0);
  const expenses = state.transactions
    .filter((entry) => entry.type === 'expense')
    .reduce((sum, entry) => sum + parseNumber(entry.amount), 0);

  return {
    annualIncrement,
    expenses,
    harvestVolume,
    income,
    openTasks,
    result: income - expenses,
    sustainableHarvest,
    totalArea,
    totalStock,
  };
}

function getSpruceShareFactor(state) {
  const standAreas = state.stands.map((stand) => ({
    areaHa: parseNumber(stand.areaHa),
    rows: normalizeSpeciesComposition(stand),
  }));
  const totalArea = standAreas.reduce((sum, stand) => sum + stand.areaHa, 0);

  if (totalArea <= 0) {
    return 0.5;
  }

  const spruceArea = standAreas.reduce((sum, stand) => {
    const spruceShare = stand.rows
      .filter((row) => ['fichte', 'tanne'].includes(row.speciesId))
      .reduce((shareSum, row) => shareSum + parseNumber(row.share), 0);

    return sum + stand.areaHa * (spruceShare / 100);
  }, 0);

  return Math.min(1, spruceArea / totalArea);
}

function getWarningLevelFactor(warningLevel) {
  if (warningLevel === 'hoch') {
    return 22;
  }

  if (warningLevel === 'mittel') {
    return 12;
  }

  return 3;
}

function getRiskLabel(score) {
  if (score >= 75) {
    return 'hoch';
  }

  if (score >= 45) {
    return 'mittel';
  }

  return 'niedrig';
}

function calculateBarkBeetleRiskDay(day, context) {
  const maxTemperature = day.maxTemperature;
  const meanTemperature = day.meanTemperature;
  const precipitation = day.precipitation;
  const humidity = day.meanHumidity;
  const tempScore = Math.max(0, Math.min(35, (maxTemperature - 16.5) * 2.2));
  const heatStressScore = maxTemperature >= 30 ? 18 : maxTemperature >= 26 ? 10 : 0;
  const dryScore = precipitation < 1 ? 18 : precipitation < 4 ? 10 : 0;
  const humidityScore = humidity && humidity < 55 ? 12 : humidity && humidity < 65 ? 6 : 0;
  const droughtScore = context.weekPrecipitation < 12 ? 14 : context.weekPrecipitation < 25 ? 7 : 0;
  const spruceScore = context.spruceShareFactor * 12;
  const warningScore = getWarningLevelFactor(context.warningLevel);
  const coolPenalty = meanTemperature < 12 ? 15 : 0;
  const rainPenalty = precipitation >= 10 ? 12 : 0;
  const score = Math.max(
    0,
    Math.min(
      100,
      tempScore +
        heatStressScore +
        dryScore +
        humidityScore +
        droughtScore +
        spruceScore +
        warningScore -
        coolPenalty -
        rainPenalty,
    ),
  );

  return {
    ...day,
    label: getRiskLabel(score),
    score,
  };
}

function buildWeatherRiskRows(weatherData, state) {
  const hourly = weatherData.hourly;
  const groupedDays = new Map();

  hourly.time.forEach((time, index) => {
    const dayKey = time.slice(0, 10);
    const entry = groupedDays.get(dayKey) || {
      date: dayKey,
      humidityValues: [],
      precipitation: 0,
      precipitationProbabilityValues: [],
      temperatures: [],
    };

    entry.temperatures.push(hourly.temperature_2m[index]);
    entry.humidityValues.push(hourly.relative_humidity_2m[index]);
    entry.precipitation += hourly.precipitation[index] || 0;
    entry.precipitationProbabilityValues.push(hourly.precipitation_probability[index] || 0);
    groupedDays.set(dayKey, entry);
  });

  const days = [...groupedDays.values()].slice(0, 7).map((day) => ({
    date: day.date,
    maxTemperature: Math.max(...day.temperatures),
    meanHumidity:
      day.humidityValues.reduce((sum, value) => sum + value, 0) / Math.max(1, day.humidityValues.length),
    meanTemperature:
      day.temperatures.reduce((sum, value) => sum + value, 0) / Math.max(1, day.temperatures.length),
    precipitation: day.precipitation,
    precipitationProbability: Math.max(...day.precipitationProbabilityValues),
  }));
  const context = {
    spruceShareFactor: getSpruceShareFactor(state),
    warningLevel: state.weatherSettings.warningLevel,
    weekPrecipitation: days.reduce((sum, day) => sum + day.precipitation, 0),
  };

  return days.map((day) => calculateBarkBeetleRiskDay(day, context));
}

function normalizeTextForMatching(value) {
  return normalizeImportValue(value)
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss');
}

function detectSawmillAssortment(line) {
  const normalizedLine = normalizeTextForMatching(line);
  const match = sawmillAssortmentMatchers.find((matcher) =>
    matcher.terms.some((term) => normalizedLine.includes(normalizeTextForMatching(term))),
  );

  return match?.id || '';
}

function extractSawmillVolume(line) {
  const volumeMatch = line.match(/(\d+(?:[.,]\d+)?)\s*(?:fm|efm|fmo|m3|m³)\b/i);

  return volumeMatch ? parseLocaleNumber(volumeMatch[1]) : 0;
}

function extractSawmillUnitPrice(line) {
  const unitPriceMatch =
    line.match(/(\d+(?:[.,]\d+)?)\s*(?:eur|€)?\s*\/\s*(?:fm|efm|fmo|m3|m³)/i) ||
    line.match(/(\d+(?:[.,]\d+)?)\s*(?:eur|€)\s*(?:je|pro)\s*(?:fm|efm|fmo|m3|m³)/i);

  return unitPriceMatch ? parseLocaleNumber(unitPriceMatch[1]) : 0;
}

function extractSawmillAmount(line, volume, unitPrice) {
  const amountMatches = [...line.matchAll(/-?\d+(?:\.\d{3})*(?:,\d{2})|-?\d+(?:[.,]\d{2})\s*(?:eur|€)/gi)]
    .map((match) => parseLocaleNumber(match[0]))
    .filter((amount) => amount > 0);
  const calculatedAmount = volume > 0 && unitPrice > 0 ? volume * unitPrice : 0;
  const plausibleTotals = amountMatches.filter(
    (amount) =>
      amount > volume &&
      (calculatedAmount <= 0 || Math.abs(amount - calculatedAmount) / calculatedAmount < 0.2),
  );

  if (plausibleTotals.length > 0) {
    return plausibleTotals[plausibleTotals.length - 1];
  }

  return calculatedAmount;
}

function toIsoDate(year, month, day) {
  const numericYear = Number(year);
  const numericMonth = Number(month);
  const numericDay = Number(day);
  const date = new Date(Date.UTC(numericYear, numericMonth - 1, numericDay));

  if (
    date.getUTCFullYear() !== numericYear ||
    date.getUTCMonth() !== numericMonth - 1 ||
    date.getUTCDate() !== numericDay
  ) {
    return '';
  }

  return `${String(numericYear).padStart(4, '0')}-${String(numericMonth).padStart(2, '0')}-${String(
    numericDay,
  ).padStart(2, '0')}`;
}

function normalizeTwoDigitYear(year) {
  const numericYear = Number(year);

  return numericYear >= 70 ? 1900 + numericYear : 2000 + numericYear;
}

function extractDateFromLine(line) {
  const isoMatch = line.match(/\b(20\d{2}|19\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);

  if (isoMatch) {
    return toIsoDate(isoMatch[1], isoMatch[2], isoMatch[3]);
  }

  const localMatch = line.match(/\b(0?[1-9]|[12]\d|3[01])[.\-/](0?[1-9]|1[0-2])[.\-/](\d{2}|\d{4})\b/);

  if (!localMatch) {
    return '';
  }

  const year = localMatch[3].length === 2 ? normalizeTwoDigitYear(localMatch[3]) : Number(localMatch[3]);

  return toIsoDate(year, localMatch[2], localMatch[1]);
}

function detectBillingDate(text, fallbackDate = '') {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const preferredDateLine = lines.find((line) =>
    /rechnung|beleg|abrechnung|datum|ausstellung|lieferschein|lieferdatum/i.test(line) &&
    extractDateFromLine(line),
  );
  const anyDateLine = lines.find((line) => extractDateFromLine(line));

  return extractDateFromLine(preferredDateLine || anyDateLine || '') || fallbackDate;
}

function detectBillingReference(text) {
  const match = String(text || '').match(
    /(?:rechnung(?:snummer)?|beleg(?:nummer)?|abrechnung(?:snummer)?|lieferschein(?:nummer)?|nr\.?)\s*[:#]?\s*([A-Z0-9][A-Z0-9./-]{2,})/i,
  );

  return match ? match[1] : '';
}

function createBillingDocumentSummary(rows = []) {
  const amount = rows.reduce((sum, row) => sum + row.amount, 0);
  const volumeFm = rows.reduce((sum, row) => sum + row.volumeFm, 0);

  return {
    amount,
    averagePricePerFm: volumeFm > 0 ? amount / volumeFm : 0,
    positions: rows.length,
    volumeFm,
  };
}

function getTransactionYear(transaction) {
  const parsedDate = new Date(`${transaction.date}T00:00:00`);

  return Number.isNaN(parsedDate.getTime()) ? new Date().getFullYear() : parsedDate.getFullYear();
}

function getAvailableFinanceYears(transactions = []) {
  const years = [...new Set(transactions.map(getTransactionYear))].sort((a, b) => b - a);
  const currentYear = new Date().getFullYear();

  return years.length > 0 ? years : [currentYear];
}

function buildParcelFinanceRows(state, year) {
  const rowsByParcelId = new Map(
    state.parcels.map((parcel) => [
      parcel.id,
      {
        expenses: 0,
        income: 0,
        parcel,
        result: 0,
      },
    ]),
  );

  state.transactions
    .filter((entry) => getTransactionYear(entry) === year && entry.parcelId)
    .forEach((entry) => {
      const row = rowsByParcelId.get(entry.parcelId);

      if (!row) {
        return;
      }

      const amount = parseNumber(entry.amount);

      if (entry.type === 'income') {
        row.income += amount;
      } else {
        row.expenses += amount;
      }

      row.result = row.income - row.expenses;
    });

  return [...rowsByParcelId.values()];
}

function parseSawmillBillingRows(text, parcelId, billingDate) {
  const detectedBillingDate = detectBillingDate(text, billingDate);
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rows = [];
  const skipped = [];

  lines.forEach((line, index) => {
    const assortment = detectSawmillAssortment(line);
    const volume = extractSawmillVolume(line);

    if (!assortment || volume <= 0) {
      skipped.push(`Zeile ${index + 1}: keine Holzart oder Menge erkannt.`);
      return;
    }

    const unitPrice = extractSawmillUnitPrice(line);
    const amount = extractSawmillAmount(line, volume, unitPrice);

    rows.push({
      amount,
      assortment,
      date: detectedBillingDate,
      line,
      parcelId,
      pricePerFm: unitPrice || (amount > 0 ? amount / volume : 0),
      volumeFm: volume,
    });
  });

  return {
    billingDate: detectedBillingDate,
    reference: detectBillingReference(text),
    rows,
    skipped,
    summary: createBillingDocumentSummary(rows),
  };
}

function App() {
  const [forestState, setForestState] = useState(loadState);
  const [activeModule, setActiveModule] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [cloudStatus, setCloudStatus] = useState(
    isFirebaseConfigured ? 'Bitte anmelden.' : 'Demo-Modus · Daten werden lokal im Browser gespeichert.',
  );
  const [cloudReadyKey, setCloudReadyKey] = useState(0);
  const isCloudReadyRef = useRef(!isFirebaseConfigured);
  const saveTimeoutRef = useRef(null);
  const lastSavedCloudStateRef = useRef('');
  const summary = useMemo(() => calculateSummary(forestState), [forestState]);
  const activeStorageKey = getUserStorageKey(authUser?.uid);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      return undefined;
    }

    return subscribeToAuthState((user) => {
      if (user?.isAnonymous) {
        logoutUser();
        setAuthUser(null);
        setAuthReady(true);
        return;
      }

      setAuthUser(user);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !authUser) {
      return undefined;
    }

    let isMounted = true;
    isCloudReadyRef.current = false;
    lastSavedCloudStateRef.current = '';
    setActiveModule(null);
    setCloudStatus('Firebase wird verbunden.');

    loadCloudState(authUser)
      .then((cloudState) => {
        if (!isMounted) {
          return;
        }

        const normalizedState = cloudState
          ? normalizeState(cloudState)
          : loadState(getUserStorageKey(authUser.uid));

        lastSavedCloudStateRef.current = cloudState ? JSON.stringify(normalizedState) : '';
        setForestState(normalizedState);
        saveState(normalizedState, getUserStorageKey(authUser.uid));

        isCloudReadyRef.current = true;
        setCloudReadyKey((currentKey) => currentKey + 1);
        setCloudStatus(`Firebase-Sync aktiv: ${authUser.displayName || authUser.email}`);
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }

        isCloudReadyRef.current = true;
        setCloudReadyKey((currentKey) => currentKey + 1);
        setCloudStatus(`Firebase nicht erreichbar. Lokal gespeichert: ${authUser.email}`);
      });

    return () => {
      isMounted = false;
    };
  }, [authUser]);

  useEffect(() => {
    if (!isFirebaseConfigured || !authUser || !isCloudReadyRef.current) {
      return undefined;
    }

    const serializedState = JSON.stringify(forestState);

    if (serializedState === lastSavedCloudStateRef.current) {
      return undefined;
    }

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = window.setTimeout(() => {
      saveCloudState(forestState, authUser)
        .then(() => {
          lastSavedCloudStateRef.current = serializedState;
          setCloudStatus(`Firebase-Sync aktiv: ${authUser.displayName || authUser.email}`);
        })
        .catch(() => {
          setCloudStatus('Firebase-Speicherung fehlgeschlagen. Lokal gespeichert.');
        });
    }, 800);

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [authUser, cloudReadyKey, forestState]);

  useEffect(() => {
    const syncedState = syncStandsWithParcels(forestState);

    if (hasStandSyncChanges(forestState, syncedState)) {
      setForestState(syncedState);
      saveState(syncedState, activeStorageKey);
    }
  }, [activeStorageKey, forestState]);

  const updateState = (updater) => {
    setForestState((currentState) => {
      const nextState = typeof updater === 'function' ? updater(currentState) : updater;
      saveState(nextState, activeStorageKey);
      return nextState;
    });
  };

  const modules = [
    {
      id: 'flaechen',
      title: 'Waldflächen',
      value: `${formatNumber(summary.totalArea)} ha`,
      label: `${forestState.parcels.length} Grundstücke`,
      description: 'Grundstücke, KG, Grundstücksnummern, Standort und Erschließung.',
    },
    {
      id: 'arbeiten',
      title: 'Arbeiten',
      value: String(summary.openTasks),
      label: 'offene Arbeiten',
      description: 'Forstschutz, Pflege, Aufforstung, Durchforstung und Termine.',
    },
    {
      id: 'holzbestand',
      title: 'Holzbestand',
      value: `${formatNumber(summary.totalStock)} fm`,
      label: `${formatNumber(summary.sustainableHarvest)} fm nachhaltig/Jahr`,
      description: 'Bestände, Baumarten, Vorrat, Zuwachs und Nutzungspotenzial.',
    },
    {
      id: 'kosten',
      title: 'Kosten & Erlöse',
      value: euroFormatter.format(summary.result),
      label: 'Betriebsergebnis',
      description: 'Holzerlöse, Pflegekosten, Förderung, Maschinen und Rechnungen.',
    },
    {
      id: 'wetter',
      title: 'Wetter & Käferrisiko',
      value: forestState.weatherSettings.warningLevel === 'hoch' ? 'erhöht' : 'Prognose',
      label: 'Open-Meteo + Warndienst',
      description: 'Wettermodell, Trockenstress und Borkenkäfer-Risiko für die nächsten Tage.',
    },
  ];

  if (activeModule) {
    return (
      <main className="app-shell">
        <section className="dashboard detail-page" aria-labelledby="detail-title">
          <button className="back-button" onClick={() => setActiveModule(null)} type="button">
            Zurück
          </button>

          {activeModule === 'flaechen' && <ParcelsModule state={forestState} updateState={updateState} />}
          {activeModule === 'arbeiten' && <TasksModule state={forestState} updateState={updateState} />}
          {activeModule === 'holzbestand' && <TimberModule state={forestState} updateState={updateState} />}
          {activeModule === 'kosten' && <FinanceModule state={forestState} summary={summary} updateState={updateState} />}
          {activeModule === 'wetter' && <WeatherRiskModule state={forestState} updateState={updateState} />}
        </section>
      </main>
    );
  }

  if (!authReady) {
    return (
      <main className="app-shell">
        <section className="dashboard auth-page" aria-labelledby="auth-title">
          <header className="dashboard-header">
            <p className="eyebrow">Demo-Forstbetrieb</p>
            <h1 id="auth-title">Mein Wald</h1>
            <p className="cloud-status">Anmeldung wird geprüft.</p>
          </header>
        </section>
      </main>
    );
  }

  if (isFirebaseConfigured && !authUser) {
    return <AuthScreen />;
  }

  return (
    <main className="app-shell">
      <div className="demo-banner" role="status" aria-label="Demo-Hinweis">
        🌳 <strong>DEMO-VERSION</strong> — Beispieldaten, kein Login erforderlich · Alle Daten werden lokal im Browser gespeichert und täglich zurückgesetzt.
      </div>
      <section className="dashboard" aria-labelledby="dashboard-title">
        <header className="dashboard-header">
          <p className="eyebrow">Demo-Forstbetrieb</p>
          <h1 id="dashboard-title">Mein Wald</h1>
          <p className="cloud-status">{cloudStatus}</p>
          {isFirebaseConfigured && authUser && (
            <button className="logout-button" onClick={logoutUser} type="button">
              Abmelden
            </button>
          )}
        </header>

        <section className="overview-band" aria-label="Betriebsüberblick">
          <div>
            <span>Gesamtfläche</span>
            <strong>{formatNumber(summary.totalArea)} ha</strong>
          </div>
          <div>
            <span>Holzvorrat</span>
            <strong>{formatNumber(summary.totalStock)} fm</strong>
          </div>
          <div>
            <span>Jährlicher Zuwachs</span>
            <strong>{formatNumber(summary.annualIncrement)} fm</strong>
          </div>
          <div>
            <span>Ergebnis</span>
            <strong>{euroFormatter.format(summary.result)}</strong>
          </div>
        </section>

        <div className="module-grid">
          {modules.map((module) => (
            <button
              className="module-card"
              key={module.id}
              onClick={() => setActiveModule(module.id)}
              type="button"
            >
              <span className="module-title">{module.title}</span>
              <strong>{module.value}</strong>
              <span className="module-label">{module.label}</span>
              <span className="module-description">{module.description}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

function KatasterMapPicker({ existingParcels, onAddParcel }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const [mapStatus, setMapStatus] = useState('Katasterkarte wird geladen.');
  const [selectedParcel, setSelectedParcel] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function initializeMap() {
      try {
        loadExternalStylesheet(MAPLIBRE_CSS_URL);
        await loadExternalScript(MAPLIBRE_SCRIPT_URL);

        if (!isMounted || !mapContainerRef.current || mapRef.current) {
          return;
        }

        const map = new window.maplibregl.Map({
          center: [14.844, 46.84],
          container: mapContainerRef.current,
          maxZoom: 19,
          minZoom: 7,
          style: BEV_KATASTER_STYLE,
          zoom: 13,
        });

        mapRef.current = map;
        map.addControl(new window.maplibregl.NavigationControl({ showCompass: false }), 'top-right');

        map.on('error', (event) => {
          if (!isMounted) {
            return;
          }

          const message = event?.error?.message || 'Kartendaten konnten nicht vollständig geladen werden.';
          setMapStatus(`Kartenfehler: ${message}`);
        });

        map.on('load', () => {
          if (!isMounted) {
            return;
          }

          map.addSource('selected-parcel', {
            data: { features: [], type: 'FeatureCollection' },
            type: 'geojson',
          });
          map.addLayer({
            id: 'selected-parcel-fill',
            paint: {
              'fill-color': '#2f4f35',
              'fill-opacity': 0.22,
            },
            source: 'selected-parcel',
            type: 'fill',
          });
          map.addLayer({
            id: 'selected-parcel-line',
            paint: {
              'line-color': '#2f4f35',
              'line-width': 3,
            },
            source: 'selected-parcel',
            type: 'line',
          });
          setMapStatus('Zoome auf dein Grundstück und klicke es an.');
        });

        map.on('click', async (event) => {
          const features = map.queryRenderedFeatures(event.point, {
            layers: KATASTER_CLICK_LAYERS.filter((layerId) => map.getLayer(layerId)),
          });
          const parcelFeature =
            features.find((feature) => feature.sourceLayer === 'gst') || features[0];

          if (!parcelFeature) {
            setSelectedParcel(null);
            setMapStatus('An dieser Stelle wurde kein Grundstück gefunden. Näher hineinzoomen und erneut klicken.');
            return;
          }

          setMapStatus('Grundstücksdaten werden geladen.');

          try {
            const reference = getFeatureParcelReference(parcelFeature);
            const details = await fetchKatasterParcelDetails(reference);
            const parcel = createParcelFromKatasterDetails(details, reference);
            const geometry = details?.geometry || parcelFeature.geometry;
            const selectedSource = map.getSource('selected-parcel');

            if (selectedSource && geometry) {
              selectedSource.setData({
                features: [
                  {
                    geometry,
                    properties: {},
                    type: 'Feature',
                  },
                ],
                type: 'FeatureCollection',
              });
            }

            setSelectedParcel(parcel);
            setMapStatus(`Ausgewählt: ${parcel.cadastralMunicipalityNumber || '-'} / ${parcel.plotNumber}`);
          } catch {
            setSelectedParcel(null);
            setMapStatus('Dieses Grundstück konnte nicht aus der BEV-API geladen werden.');
          }
        });
      } catch {
        if (isMounted) {
          setMapStatus('Katasterkarte konnte nicht geladen werden.');
        }
      }
    }

    initializeMap();

    return () => {
      isMounted = false;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  const selectedParcelExists = selectedParcel
    ? existingParcels.some(
        (parcel) =>
          normalizeParcelKey(parcel.cadastralMunicipalityNumber, parcel.plotNumber) ===
          normalizeParcelKey(
            selectedParcel.cadastralMunicipalityNumber,
            selectedParcel.plotNumber,
          ),
      )
    : false;
  const selectedParcelIncomplete =
    selectedParcel &&
    (!selectedParcel.cadastralMunicipalityNumber || !selectedParcel.plotNumber);

  return (
    <section className="entry-form map-picker-card">
      <h2>Grundstück auf Katasterkarte auswählen</h2>
      <p className="form-note">
        Katasterdarstellung und Grundstücksdaten kommen vom BEV. Die Auswahl funktioniert ab hoher
        Zoomstufe, wenn Grundstücksgrenzen und Nummern sichtbar sind.
      </p>

      <div className="kataster-map" ref={mapContainerRef} />

      <div className="map-picker-panel">
        <p className="status-text">{mapStatus}</p>
        {selectedParcel && (
          <div className="selected-parcel-card">
            <div>
              <span>Ausgewähltes Grundstück</span>
              <strong>
                KG {selectedParcel.cadastralMunicipalityNumber || '-'} · Gst.{' '}
                {selectedParcel.plotNumber || '-'}
              </strong>
              <span>
                {selectedParcel.cadastralMunicipality || 'KG-Name nicht übernommen'} ·{' '}
                {selectedParcel.areaHa ? `${selectedParcel.areaHa} ha` : 'Fläche nicht übernommen'}
              </span>
            </div>
            <button
              className="save-button"
              disabled={selectedParcelExists || selectedParcelIncomplete}
              onClick={() => onAddParcel(selectedParcel)}
              type="button"
            >
              {selectedParcelExists
                ? 'Bereits vorhanden'
                : selectedParcelIncomplete
                  ? 'Daten unvollständig'
                  : 'Grundstück hinzufügen'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function ParcelsModule({ state, updateState }) {
  const emptyParcel = {
    id: createId('parcel'),
    name: '',
    cadastralMunicipality: '',
    cadastralMunicipalityNumber: '',
    plotNumber: '',
    areaHa: '',
    altitude: '',
    slope: '',
    access: 'Forststraße vorhanden',
    protection: 'keine Angabe',
    siteType: 'montan',
    mainSpecies: 'Fichte',
    notes: '',
  };
  const [draft, setDraft] = useState(emptyParcel);
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [importPreview, setImportPreview] = useState(null);
  const totalArea = state.parcels.reduce((sum, parcel) => sum + parseNumber(parcel.areaHa), 0);

  const updateParcel = (parcelId, fieldName, value) => {
    updateState((currentState) => ({
      ...currentState,
      parcels: currentState.parcels.map((parcel) =>
        parcel.id === parcelId ? { ...parcel, [fieldName]: value } : parcel,
      ),
    }));
  };

  const addParcel = (event) => {
    event.preventDefault();

    if (!draft.name.trim() || !draft.plotNumber.trim()) {
      return;
    }

    updateState((currentState) =>
      syncStandsWithParcels({
        ...currentState,
        parcels: [...currentState.parcels, draft],
      }),
    );
    setDraft({ ...emptyParcel, id: createId('parcel') });
  };

  const addMapParcel = (parcel) => {
    updateState((currentState) => {
      const parcelExists = currentState.parcels.some(
        (currentParcel) =>
          normalizeParcelKey(currentParcel.cadastralMunicipalityNumber, currentParcel.plotNumber) ===
          normalizeParcelKey(parcel.cadastralMunicipalityNumber, parcel.plotNumber),
      );

      if (parcelExists) {
        return currentState;
      }

      return syncStandsWithParcels({
        ...currentState,
        parcels: [...currentState.parcels, { ...parcel, id: createId('parcel') }],
      });
    });
  };

  const analyzeParcelImport = (event) => {
    event.preventDefault();

    const preview = parseParcelImportRows(importText, state.parcels);
    setImportPreview(preview);

    if (preview.parcels.length === 0) {
      setImportStatus(
        preview.skipped.length > 0 || preview.errors.length > 0
          ? 'Keine neuen Grundstücke gefunden. Prüfe die Vorschau.'
          : 'Keine gültigen Grundstücke zum Importieren gefunden.',
      );
      return;
    }

    setImportStatus(
      `${preview.parcels.length} neue Grundstück${preview.parcels.length === 1 ? '' : 'e'} bereit zum Import.`,
    );
  };

  const confirmParcelImport = () => {
    if (!importPreview || importPreview.parcels.length === 0) {
      return;
    }

    updateState((currentState) =>
      syncStandsWithParcels({
        ...currentState,
        parcels: [...currentState.parcels, ...importPreview.parcels],
      }),
    );
    setImportText('');
    setImportPreview(null);
    setImportStatus(
      [
        `${importPreview.parcels.length} Grundstück${importPreview.parcels.length === 1 ? '' : 'e'} importiert.`,
        importPreview.skipped.length > 0 ? `${importPreview.skipped.length} übersprungen.` : '',
        importPreview.errors.length > 0 ? `${importPreview.errors.length} fehlerhaft.` : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
  };

  const handleImportTextChange = (value) => {
    setImportText(value);
    setImportStatus('');
    setImportPreview(null);
  };

  const handleImportFileChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      handleImportTextChange(String(reader.result || ''));
      setImportStatus(`${file.name} geladen. Importvorschau prüfen.`);
    };
    reader.onerror = () => {
      setImportStatus('Datei konnte nicht gelesen werden.');
    };
    reader.readAsText(file);
  };

  const deleteParcel = (parcelId) => {
    updateState((currentState) =>
      syncStandsWithParcels({
        ...currentState,
        parcels: currentState.parcels.filter((parcel) => parcel.id !== parcelId),
        stands: currentState.stands.filter((stand) => stand.parcelId !== parcelId),
        tasks: currentState.tasks.map((task) =>
          task.parcelId === parcelId ? { ...task, parcelId: '' } : task,
        ),
      }),
    );
  };

  return (
    <>
      <header className="dashboard-header">
        <p className="eyebrow">Kataster & Standort</p>
        <h1 id="detail-title">Waldflächen</h1>
      </header>

      <section className="summary-grid">
        <SummaryCard label="Gesamtfläche" value={`${formatNumber(totalArea)} ha`} />
        <SummaryCard label="Grundstücke" value={state.parcels.length} />
        <SummaryCard label="Katastralgemeinden" value={new Set(state.parcels.map((parcel) => parcel.cadastralMunicipality)).size} />
      </section>

      <KatasterMapPicker existingParcels={state.parcels} onAddParcel={addMapParcel} />

      <form className="entry-form" onSubmit={addParcel}>
        <h2>Grundstück über Katastral-/Grundstücksnummer hinzufügen</h2>
        <div className="form-grid three">
          <Field label="Bezeichnung" value={draft.name} onChange={(value) => setDraft({ ...draft, name: value })} />
          <Field label="Katastralgemeinde" value={draft.cadastralMunicipality} onChange={(value) => setDraft({ ...draft, cadastralMunicipality: value })} />
          <Field label="KG-Nummer" value={draft.cadastralMunicipalityNumber} onChange={(value) => setDraft({ ...draft, cadastralMunicipalityNumber: value })} />
          <Field label="Grundstücksnummer" value={draft.plotNumber} onChange={(value) => setDraft({ ...draft, plotNumber: value })} />
          <Field label="Fläche ha" type="number" value={draft.areaHa} onChange={(value) => setDraft({ ...draft, areaHa: value })} />
          <Field label="Seehöhe m" type="number" value={draft.altitude} onChange={(value) => setDraft({ ...draft, altitude: value })} />
          <Field label="Hangneigung %" type="number" value={draft.slope} onChange={(value) => setDraft({ ...draft, slope: value })} />
          <Field label="Hauptbaumart" value={draft.mainSpecies} onChange={(value) => setDraft({ ...draft, mainSpecies: value })} />
          <Field label="Erschließung" value={draft.access} onChange={(value) => setDraft({ ...draft, access: value })} />
        </div>
        <label className="field">
          <span>Notizen</span>
          <textarea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} rows="3" />
        </label>
        <button className="save-button" type="submit">Grundstück hinzufügen</button>
      </form>

      <form className="entry-form" onSubmit={analyzeParcelImport}>
        <h2>Grundstücke importieren</h2>
        <p className="form-note">
          Pro Zeile: KG-Nummer; Katastralgemeinde; Grundstücksnummer; Fläche ha; Bezeichnung.
          Minimal funktioniert auch: KG-Nummer Grundstücksnummer Fläche Bezeichnung. Kopfzeilen,
          Leerzeilen und Zeilen mit # werden ignoriert; vorhandene Grundstücke werden übersprungen.
          Reine KG-/Gemeindelisten brauchen zusätzlich eine Spalte Grundstücksnummer.
        </p>
        <label className="field">
          <span>CSV-/Textdatei hochladen</span>
          <input accept=".csv,.txt,.tsv,text/csv,text/plain" onChange={handleImportFileChange} type="file" />
        </label>
        <label className="field">
          <span>Aus Excel kopieren oder Liste einfügen</span>
          <textarea
            onChange={(event) => handleImportTextChange(event.target.value)}
            placeholder={'77220;Wolfsberg;123/4;4,20;Südhang\n77220 124/1 2,35 Nordhang'}
            rows="5"
            value={importText}
          />
        </label>
        <div className="import-actions">
          <button className="save-button" type="submit">Vorschau prüfen</button>
          <button
            className="save-button"
            disabled={!importPreview || importPreview.parcels.length === 0}
            onClick={confirmParcelImport}
            type="button"
          >
            Import bestätigen
          </button>
        </div>
        {importStatus && <p className="status-text">{importStatus}</p>}
        {importPreview && (
          <section className="import-preview" aria-label="Importvorschau">
            <div className="import-preview-summary">
              <span>{importPreview.parcels.length} neu</span>
              <span>{importPreview.skipped.length} übersprungen</span>
              <span>{importPreview.errors.length} fehlerhaft</span>
            </div>

            {importPreview.parcels.length > 0 && (
              <div className="import-preview-table">
                <div className="import-preview-row import-preview-head">
                  <span>KG-Nr.</span>
                  <span>KG</span>
                  <span>Gst.-Nr.</span>
                  <span>Fläche</span>
                  <span>Bezeichnung</span>
                </div>
                {importPreview.parcels.slice(0, 8).map((parcel) => (
                  <div className="import-preview-row" key={parcel.id}>
                    <span>{parcel.cadastralMunicipalityNumber}</span>
                    <span>{parcel.cadastralMunicipality || '-'}</span>
                    <span>{parcel.plotNumber}</span>
                    <span>{parcel.areaHa || '-'}</span>
                    <span>{parcel.name}</span>
                  </div>
                ))}
              </div>
            )}

            {(importPreview.skipped.length > 0 || importPreview.errors.length > 0) && (
              <ul className="import-message-list">
                {[...importPreview.skipped, ...importPreview.errors].slice(0, 8).map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
          </section>
        )}
      </form>

      <div className="record-list">
        {state.parcels.map((parcel) => (
          <article className="record-card" key={parcel.id}>
            <div className="record-header">
              <div>
                <span>{parcel.cadastralMunicipality || 'Keine KG'} · Gst. {parcel.plotNumber || '-'}</span>
                <h2>{parcel.name || 'Unbenanntes Grundstück'}</h2>
              </div>
              <strong>{formatNumber(parseNumber(parcel.areaHa))} ha</strong>
            </div>
            <div className="form-grid three compact">
              <Field label="KG" value={parcel.cadastralMunicipality} onChange={(value) => updateParcel(parcel.id, 'cadastralMunicipality', value)} />
              <Field label="KG-Nr." value={parcel.cadastralMunicipalityNumber} onChange={(value) => updateParcel(parcel.id, 'cadastralMunicipalityNumber', value)} />
              <Field label="Gst.-Nr." value={parcel.plotNumber} onChange={(value) => updateParcel(parcel.id, 'plotNumber', value)} />
              <Field label="Fläche ha" type="number" value={parcel.areaHa} onChange={(value) => updateParcel(parcel.id, 'areaHa', value)} />
              <Field label="Seehöhe m" type="number" value={parcel.altitude} onChange={(value) => updateParcel(parcel.id, 'altitude', value)} />
              <Field label="Hang %" type="number" value={parcel.slope} onChange={(value) => updateParcel(parcel.id, 'slope', value)} />
            </div>
            <p>{parcel.siteType} · {parcel.access} · {parcel.protection}</p>
            <button className="danger-button" onClick={() => deleteParcel(parcel.id)} type="button">Grundstück löschen</button>
          </article>
        ))}
      </div>
    </>
  );
}

function TasksModule({ state, updateState }) {
  const [draft, setDraft] = useState({
    id: createId('task'),
    title: '',
    type: 'Forstschutz',
    parcelId: state.parcels[0]?.id || '',
    dueDate: new Date().toISOString().slice(0, 10),
    priority: 'mittel',
    status: 'offen',
    areaHa: '',
    quantity: '',
    unit: 'ha',
    plannedCost: '',
    note: '',
  });
  const openTasks = state.tasks.filter((task) => task.status !== 'erledigt');

  const addTask = (event) => {
    event.preventDefault();

    if (!draft.title.trim()) {
      return;
    }

    updateState((currentState) => ({ ...currentState, tasks: [...currentState.tasks, draft] }));
    setDraft({ ...draft, id: createId('task'), title: '', quantity: '', plannedCost: '', note: '' });
  };

  const updateTask = (taskId, fieldName, value) => {
    updateState((currentState) => ({
      ...currentState,
      tasks: currentState.tasks.map((task) =>
        task.id === taskId ? { ...task, [fieldName]: value } : task,
      ),
    }));
  };

  const deleteTask = (taskId) => {
    updateState((currentState) => ({
      ...currentState,
      tasks: currentState.tasks.filter((task) => task.id !== taskId),
    }));
  };

  return (
    <>
      <header className="dashboard-header">
        <p className="eyebrow">Arbeitsplanung</p>
        <h1 id="detail-title">Arbeiten</h1>
      </header>

      <section className="summary-grid">
        <SummaryCard label="Offen" value={openTasks.length} />
        <SummaryCard label="Hoch priorisiert" value={state.tasks.filter((task) => task.priority === 'hoch' && task.status !== 'erledigt').length} />
        <SummaryCard label="Geplante Kosten" value={euroFormatter.format(state.tasks.reduce((sum, task) => sum + parseNumber(task.plannedCost), 0))} />
      </section>

      <section className="reference-card">
        <h2>Konkrete Kärnten-Richtwerte</h2>
        <div className="reference-grid">
          <span>Fichte aufforsten: {euroFormatter.format(state.workCosts.aufforstungFichte)} / Stück</span>
          <span>Weißtanne aufforsten: {euroFormatter.format(state.workCosts.aufforstungTanne)} / Stück</span>
          <span>Laubholz aufforsten: {euroFormatter.format(state.workCosts.aufforstungLaubholz)} / Stück</span>
          <span>Jungbestandspflege: {euroFormatter.format(state.workCosts.jungbestandspflegeHa)} / ha</span>
        </div>
      </section>

      <form className="entry-form" onSubmit={addTask}>
        <h2>Neue Arbeit anlegen</h2>
        <div className="form-grid three">
          <Field label="Arbeit" value={draft.title} onChange={(value) => setDraft({ ...draft, title: value })} />
          <SelectField label="Grundstück" value={draft.parcelId} onChange={(value) => setDraft({ ...draft, parcelId: value })} options={state.parcels.map((parcel) => ({ value: parcel.id, label: parcel.name }))} />
          <Field label="Fällig am" type="date" value={draft.dueDate} onChange={(value) => setDraft({ ...draft, dueDate: value })} />
          <SelectField label="Typ" value={draft.type} onChange={(value) => setDraft({ ...draft, type: value })} options={['Forstschutz', 'Aufforstung', 'Kulturpflege', 'Jungbestandspflege', 'Durchforstung', 'Holzernte', 'Wegebau'].map((value) => ({ value, label: value }))} />
          <SelectField label="Priorität" value={draft.priority} onChange={(value) => setDraft({ ...draft, priority: value })} options={['niedrig', 'mittel', 'hoch'].map((value) => ({ value, label: value }))} />
          <Field label="Geplante Kosten €" type="number" value={draft.plannedCost} onChange={(value) => setDraft({ ...draft, plannedCost: value })} />
        </div>
        <button className="save-button" type="submit">Arbeit speichern</button>
      </form>

      <div className="record-list">
        {state.tasks.map((task) => (
          <article className="record-card" key={task.id}>
            <div className="record-header">
              <div>
                <span>{task.type} · {getParcelName(state.parcels, task.parcelId)}</span>
                <h2>{task.title}</h2>
              </div>
              <strong>{task.status}</strong>
            </div>
            <div className="form-grid three compact">
              <Field label="Fällig" type="date" value={task.dueDate} onChange={(value) => updateTask(task.id, 'dueDate', value)} />
              <SelectField label="Priorität" value={task.priority} onChange={(value) => updateTask(task.id, 'priority', value)} options={['niedrig', 'mittel', 'hoch'].map((value) => ({ value, label: value }))} />
              <SelectField label="Status" value={task.status} onChange={(value) => updateTask(task.id, 'status', value)} options={['offen', 'in Arbeit', 'erledigt'].map((value) => ({ value, label: value }))} />
              <Field label="Kosten €" type="number" value={task.plannedCost} onChange={(value) => updateTask(task.id, 'plannedCost', value)} />
              <Field label="Fläche ha" type="number" value={task.areaHa} onChange={(value) => updateTask(task.id, 'areaHa', value)} />
              <Field label="Notiz" value={task.note} onChange={(value) => updateTask(task.id, 'note', value)} />
            </div>
            <button className="danger-button" onClick={() => deleteTask(task.id)} type="button">Arbeit löschen</button>
          </article>
        ))}
      </div>
    </>
  );
}

function TimberModule({ state, updateState }) {
  const [selectedParcelId, setSelectedParcelId] = useState(state.parcels[0]?.id || '');
  const [harvestDraft, setHarvestDraft] = useState({
    id: createId('harvest'),
    date: new Date().toISOString().slice(0, 10),
    parcelId: state.parcels[0]?.id || '',
    assortment: 'fichteBlochholz',
    volumeFm: '',
    pricePerFm: String(state.timberPrices.fichteBlochholz),
    note: '',
  });
  const selectedParcel =
    state.parcels.find((parcel) => parcel.id === selectedParcelId) || state.parcels[0];
  const selectedStand = selectedParcel
    ? state.stands.find((stand) => stand.parcelId === selectedParcel.id)
    : null;
  const selectedStandRows = selectedStand ? calculateSpeciesGrowthRows(selectedStand) : [];
  const selectedShareTotal = selectedStandRows.reduce((sum, row) => sum + row.share, 0);
  const selectedIncrementTotal = selectedStandRows.reduce((sum, row) => sum + row.incrementFm, 0);
  const selectedOriginalStockTotal = selectedStandRows.reduce((sum, row) => sum + row.stockFm, 0);
  const selectedHarvestVolume = selectedStand
    ? calculateHarvestVolumeForParcel(state.harvests, selectedStand.parcelId)
    : 0;
  const selectedStockTotal = selectedStand
    ? calculateCurrentStandStock(selectedStand, state.harvests)
    : 0;

  useEffect(() => {
    const selectedParcelExists = state.parcels.some((parcel) => parcel.id === selectedParcelId);

    if ((!selectedParcelId || !selectedParcelExists) && state.parcels[0]?.id) {
      setSelectedParcelId(state.parcels[0].id);
    }
  }, [selectedParcelId, state.parcels]);

  const addHarvest = (event) => {
    event.preventDefault();
    const income = parseNumber(harvestDraft.volumeFm) * parseNumber(harvestDraft.pricePerFm);

    if (income <= 0) {
      return;
    }

    const transaction = {
      id: createId('transaction'),
      date: harvestDraft.date,
      type: 'income',
      category: 'Holzerlös',
      amount: String(income),
      description: `${harvestDraft.volumeFm} fm ${harvestDraft.assortment}`,
    };

    updateState((currentState) => ({
      ...currentState,
      harvests: [...currentState.harvests, harvestDraft],
      transactions: [...currentState.transactions, transaction],
    }));
    setHarvestDraft({ ...harvestDraft, id: createId('harvest'), volumeFm: '', note: '' });
  };

  const updateHarvestAssortment = (assortment) => {
    setHarvestDraft({
      ...harvestDraft,
      assortment,
      pricePerFm: String(state.timberPrices[assortment] || ''),
    });
  };

  const updateSelectedStand = (updater) => {
    if (!selectedStand) {
      return;
    }

    updateState((currentState) => ({
      ...currentState,
      stands: currentState.stands.map((stand) =>
        stand.id === selectedStand.id ? updater(stand) : stand,
      ),
    }));
  };

  const updateSpeciesComposition = (speciesId, fieldName, value) => {
    updateSelectedStand((stand) => ({
      ...stand,
      source: 'manual',
      speciesComposition: normalizeSpeciesComposition(stand).map((entry) =>
        entry.speciesId === speciesId ? { ...entry, [fieldName]: value } : entry,
      ),
    }));
  };

  const updateSelectedStandField = (fieldName, value) => {
    updateSelectedStand((stand) => ({
      ...stand,
      [fieldName]: value,
      source: 'manual',
    }));
  };

  const updateSelectedStandMainSpecies = (speciesId) => {
    const speciesDefaults = getSpeciesDefaults(speciesId);

    updateSelectedStand((stand) => ({
      ...stand,
      incrementPerHa: String(speciesDefaults.increment),
      mainSpecies: speciesId,
      source: 'manual',
      speciesComposition: normalizeSpeciesComposition(stand).map((entry) => ({
        ...entry,
        age: entry.speciesId === speciesId ? entry.age || stand.age || '' : entry.age,
        incrementPerHa:
          entry.speciesId === speciesId ? String(speciesDefaults.increment) : entry.incrementPerHa,
        share: entry.speciesId === speciesId ? '100' : '0',
        stockPerHa: entry.speciesId === speciesId ? String(speciesDefaults.stock) : entry.stockPerHa,
      })),
      speciesMix: `${speciesDefaults.label} 100 %`,
      stockPerHa: String(speciesDefaults.stock),
    }));
  };

  return (
    <>
      <header className="dashboard-header">
        <p className="eyebrow">Vorrat & Nutzung</p>
        <h1 id="detail-title">Holzbestand</h1>
      </header>

      <section className="summary-grid">
        <SummaryCard label="Vorrat" value={`${formatNumber(calculateSummary(state).totalStock)} fm`} />
        <SummaryCard label="Zuwachs/Jahr" value={`${formatNumber(calculateSummary(state).annualIncrement)} fm`} />
        <SummaryCard label="Nachhaltige Nutzung" value={`${formatNumber(calculateSummary(state).sustainableHarvest)} fm`} />
      </section>

      <section className="timber-workspace">
        <aside className="timber-parcel-column" aria-label="Grundstücke im Holzbestand">
          {state.parcels.map((parcel) => {
            const stand = state.stands.find((currentStand) => currentStand.parcelId === parcel.id);
            const increment = stand ? calculateStandIncrement(stand) : 0;
            const stock = stand ? calculateCurrentStandStock(stand, state.harvests) : 0;

            return (
              <button
                className={[
                  'timber-parcel-button',
                  selectedParcel?.id === parcel.id ? 'timber-parcel-button-active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                key={parcel.id}
                onClick={() => setSelectedParcelId(parcel.id)}
                type="button"
              >
                <span>{parcel.cadastralMunicipality || 'Keine KG'} · Gst. {parcel.plotNumber || '-'}</span>
                <strong>{parcel.name || 'Unbenanntes Grundstück'}</strong>
                <span>{parcel.areaHa || '0'} ha · {formatNumber(stock)} fm · {formatNumber(increment)} fm/Jahr</span>
              </button>
            );
          })}
        </aside>

        <section className="timber-detail-panel">
          {selectedParcel && selectedStand ? (
            <>
              <div className="timber-detail-header">
                <div>
                  <span>{selectedParcel.cadastralMunicipality || 'Keine KG'} · Gst. {selectedParcel.plotNumber || '-'}</span>
                  <h2>{selectedParcel.name || 'Unbenanntes Grundstück'}</h2>
                </div>
                <strong>{formatNumber(selectedIncrementTotal)} fm/Jahr</strong>
              </div>

              <div className="timber-detail-metrics">
                <SummaryCard label="Fläche" value={`${formatNumber(parseNumber(selectedStand.areaHa))} ha`} />
                <SummaryCard label="Vorrat" value={`${formatNumber(selectedStockTotal)} fm`} />
                <SummaryCard label="Anteil erfasst" value={`${formatNumber(selectedShareTotal)} %`} />
              </div>
              {selectedHarvestVolume > 0 && (
                <p className="status-text">
                  Ausgangsvorrat {formatNumber(selectedOriginalStockTotal)} fm minus bisher erfasste
                  Holznutzung {formatNumber(selectedHarvestVolume)} fm.
                </p>
              )}

              <div className="form-grid three compact">
                <Field label="Bestandsname" value={selectedStand.name} onChange={(value) => updateSelectedStandField('name', value)} />
                <SelectField
                  label="Hauptbaumart"
                  value={selectedStand.mainSpecies}
                  onChange={updateSelectedStandMainSpecies}
                  options={treeSpecies.map((species) => ({ value: species.id, label: species.label }))}
                />
                <Field label="Fläche ha" type="number" value={selectedStand.areaHa} onChange={(value) => updateSelectedStandField('areaHa', value)} />
                <SelectField label="Risiko" value={selectedStand.risk} onChange={(value) => updateSelectedStandField('risk', value)} options={['niedrig', 'mittel', 'hoch'].map((value) => ({ value, label: value }))} />
              </div>

              <div className="species-composition-list">
                <div className="species-row species-row-head">
                  <span>Baumart</span>
                  <span>Anteil %</span>
                  <span>Alter</span>
                  <span>Zuwachs/ha</span>
                  <span>Zuwachs/Jahr</span>
                </div>
                {selectedStandRows.map((row) => (
                  <div className="species-row" key={row.speciesId}>
                    <strong>{row.species.label}</strong>
                    <input
                      min="0"
                      max="100"
                      onChange={(event) => updateSpeciesComposition(row.speciesId, 'share', event.target.value)}
                      step="1"
                      type="number"
                      value={row.share}
                    />
                    <input
                      min="0"
                      onChange={(event) => updateSpeciesComposition(row.speciesId, 'age', event.target.value)}
                      step="1"
                      type="number"
                      value={row.age}
                    />
                    <input
                      min="0"
                      onChange={(event) => updateSpeciesComposition(row.speciesId, 'incrementPerHa', event.target.value)}
                      step="0.1"
                      type="number"
                      value={row.incrementPerHa}
                    />
                    <span>{formatNumber(row.incrementFm)} fm</span>
                  </div>
                ))}
              </div>

              {Math.round(selectedShareTotal) !== 100 && (
                <p className="status-text">Die Baumartenanteile ergeben aktuell {formatNumber(selectedShareTotal)} %. Zielwert ist 100 %.</p>
              )}
            </>
          ) : (
            <p className="status-text">Noch kein Grundstück für den Holzbestand vorhanden.</p>
          )}
        </section>
      </section>

      <form className="entry-form" onSubmit={addHarvest}>
        <h2>Holznutzung / Verkauf erfassen</h2>
        <div className="form-grid three">
          <Field label="Datum" type="date" value={harvestDraft.date} onChange={(value) => setHarvestDraft({ ...harvestDraft, date: value })} />
          <SelectField label="Grundstück" value={harvestDraft.parcelId} onChange={(value) => setHarvestDraft({ ...harvestDraft, parcelId: value })} options={state.parcels.map((parcel) => ({ value: parcel.id, label: parcel.name }))} />
          <SelectField
            label="Sortiment"
            value={harvestDraft.assortment}
            onChange={updateHarvestAssortment}
            options={Object.keys(timberPriceDefaults).map((key) => ({
              value: key,
              label: timberAssortmentLabels[key] || key,
            }))}
          />
          <Field label="Menge fm" type="number" value={harvestDraft.volumeFm} onChange={(value) => setHarvestDraft({ ...harvestDraft, volumeFm: value })} />
          <Field label="Preis €/fm" type="number" value={harvestDraft.pricePerFm} onChange={(value) => setHarvestDraft({ ...harvestDraft, pricePerFm: value })} />
          <Field label="Notiz" value={harvestDraft.note} onChange={(value) => setHarvestDraft({ ...harvestDraft, note: value })} />
        </div>
        <button className="save-button" type="submit">Nutzung speichern</button>
      </form>

    </>
  );
}

function FinanceModule({ state, summary, updateState }) {
  const availableYears = getAvailableFinanceYears(state.transactions);
  const [selectedYear, setSelectedYear] = useState(availableYears[0]);
  const [draft, setDraft] = useState({
    id: createId('transaction'),
    date: new Date().toISOString().slice(0, 10),
    type: 'expense',
    category: 'Maschine',
    parcelId: state.parcels[0]?.id || '',
    supplier: '',
    invoiceNumber: '',
    paymentStatus: 'offen',
    amount: '',
    description: '',
    note: '',
  });
  const [billingText, setBillingText] = useState('');
  const [billingParcelId, setBillingParcelId] = useState(state.parcels[0]?.id || '');
  const [billingDate, setBillingDate] = useState(new Date().toISOString().slice(0, 10));
  const [billingSupplier, setBillingSupplier] = useState('');
  const [billingReference, setBillingReference] = useState('');
  const [billingFile, setBillingFile] = useState(null);
  const [billingPreview, setBillingPreview] = useState(null);
  const [billingStatus, setBillingStatus] = useState('');
  const [isBillingImporting, setIsBillingImporting] = useState(false);
  const yearlyTransactions = state.transactions.filter(
    (entry) => getTransactionYear(entry) === selectedYear,
  );
  const yearlyIncome = yearlyTransactions.filter((entry) => entry.type === 'income').reduce((sum, entry) => sum + parseNumber(entry.amount), 0);
  const yearlyExpenses = yearlyTransactions.filter((entry) => entry.type === 'expense').reduce((sum, entry) => sum + parseNumber(entry.amount), 0);
  const parcelFinanceRows = buildParcelFinanceRows(state, selectedYear);
  const maxParcelResult = Math.max(
    1,
    ...parcelFinanceRows.map((row) => Math.abs(row.result)),
  );

  useEffect(() => {
    if (!availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  const addTransaction = (event) => {
    event.preventDefault();

    if (parseNumber(draft.amount) <= 0) {
      return;
    }

    updateState((currentState) => ({ ...currentState, transactions: [...currentState.transactions, draft] }));
    setDraft({ ...draft, id: createId('transaction'), amount: '', description: '', invoiceNumber: '', note: '' });
  };

  const updateBillingText = (value, shouldDetectDate = false) => {
    setBillingText(value);
    setBillingPreview(null);
    setBillingStatus('');

    if (shouldDetectDate) {
      const detectedDate = detectBillingDate(value, billingDate);
      const detectedReference = detectBillingReference(value);

      if (detectedDate) {
        setBillingDate(detectedDate);
      }

      if (detectedReference) {
        setBillingReference(detectedReference);
      }
    }
  };

  const handleBillingFileChange = async (event) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    setBillingStatus(`${file.name} wird gelesen.`);
    setBillingFile(file);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        const pdfText = await extractTextFromPdfFile(file);

        const detectedDate = detectBillingDate(pdfText, billingDate);
        const detectedReference = detectBillingReference(pdfText);

        updateBillingText(pdfText, true);
        setBillingStatus(
          `${file.name} geladen. PDF-Text wurde ausgelesen.${
            detectedDate ? ` Rechnungsdatum ${detectedDate} erkannt.` : ''
          }${detectedReference ? ` Belegnummer ${detectedReference} erkannt.` : ''} Vorschau prüfen.`,
        );
      } catch {
        setBillingStatus('PDF konnte nicht ausgelesen werden. Falls es ein Scan ist, braucht es OCR.');
      }
      return;
    }

    try {
      const text = await file.text();

      const detectedDate = detectBillingDate(text, billingDate);
      const detectedReference = detectBillingReference(text);

      updateBillingText(text, true);
      setBillingStatus(
        `${file.name} geladen.${detectedDate ? ` Rechnungsdatum ${detectedDate} erkannt.` : ''}${
          detectedReference ? ` Belegnummer ${detectedReference} erkannt.` : ''
        } Vorschau prüfen.`,
      );
    } catch {
      setBillingStatus('Datei konnte nicht gelesen werden.');
    }
  };

  const analyzeBilling = (event) => {
    event.preventDefault();

    const preview = parseSawmillBillingRows(billingText, billingParcelId, billingDate);
    setBillingDate(preview.billingDate);
    setBillingReference(preview.reference || billingReference);
    setBillingPreview(preview);

    if (preview.rows.length === 0) {
      setBillingStatus('Keine verkauften Holzpositionen erkannt.');
      return;
    }

    setBillingStatus(
      `${preview.rows.length} Holzposition${preview.rows.length === 1 ? '' : 'en'} erkannt. Buchungsdatum: ${
        preview.billingDate
      }.`,
    );
  };

  const confirmBillingImport = () => {
    if (!billingPreview || billingPreview.rows.length === 0) {
      return;
    }

    const importId = createId('sawmill-billing');
    setIsBillingImporting(true);
    const billingParcel = state.parcels.find((parcel) => parcel.id === billingParcelId);
    const documentRecord = {
      id: importId,
      amount: billingPreview.summary.amount,
      averagePricePerFm: billingPreview.summary.averagePricePerFm,
      billingDate: billingPreview.billingDate,
      createdAt: new Date().toISOString(),
      fileName: billingFile?.name || 'Eingefügter Abrechnungstext',
      fileType: billingFile?.type || 'text/plain',
      parcelId: billingParcelId,
      plotNumber: billingParcel?.plotNumber || '',
      positions: billingPreview.summary.positions,
      reference: billingReference || billingPreview.reference,
      source: 'sawmill-billing',
      supplier: billingSupplier,
      textPreview: billingText.slice(0, 4000),
      volumeFm: billingPreview.summary.volumeFm,
    };
    const harvests = billingPreview.rows.map((row) => ({
      id: createId('harvest'),
      date: row.date,
      parcelId: row.parcelId,
      assortment: row.assortment,
      volumeFm: String(row.volumeFm),
      pricePerFm: row.pricePerFm ? String(row.pricePerFm) : '',
      note: `Sägewerksabrechnung: ${row.line}`,
      source: importId,
    }));
    const transactions = billingPreview.rows
      .filter((row) => row.amount > 0)
      .map((row) => ({
        id: createId('transaction'),
        date: row.date,
        type: 'income',
        category: 'Sägewerk',
        amount: String(row.amount),
        description: `${billingSupplier ? `${billingSupplier}: ` : ''}${
          timberAssortmentLabels[row.assortment] || row.assortment
        }: ${formatNumber(row.volumeFm)} fm`,
        documentId: importId,
        invoiceNumber: billingReference || billingPreview.reference,
        parcelId: billingParcelId,
        paymentStatus: 'offen',
        supplier: billingSupplier,
        source: importId,
      }));

    updateState((currentState) => ({
      ...currentState,
      financeDocuments: [...(currentState.financeDocuments || []), documentRecord],
      harvests: [...currentState.harvests, ...harvests],
      transactions: [...currentState.transactions, ...transactions],
    }));
    setBillingText('');
    setBillingFile(null);
    setBillingPreview(null);
    setBillingReference('');
    setBillingSupplier('');
    setIsBillingImporting(false);
    setBillingStatus(
      `${harvests.length} Holznutzung${harvests.length === 1 ? '' : 'en'} und ${transactions.length} Erlösbuchung${transactions.length === 1 ? '' : 'en'} übernommen. Abrechnungstext wurde in der Kostenaufstellung gespeichert.`,
    );
  };

  const deleteTransaction = (transactionId) => {
    updateState((currentState) => ({
      ...currentState,
      transactions: currentState.transactions.filter((entry) => entry.id !== transactionId),
    }));
  };

  const deleteStoredDocument = (document) => {
    updateState((currentState) => ({
      ...currentState,
      financeDocuments: (currentState.financeDocuments || []).filter((entry) => entry.id !== document.id),
    }));
  };

  return (
    <>
      <header className="dashboard-header">
        <p className="eyebrow">Betriebsrechnung</p>
        <h1 id="detail-title">Kosten & Erlöse</h1>
      </header>

      <section className="summary-grid">
        <SummaryCard label={`Einnahmen ${selectedYear}`} value={euroFormatter.format(yearlyIncome)} />
        <SummaryCard label={`Ausgaben ${selectedYear}`} value={euroFormatter.format(yearlyExpenses)} />
        <SummaryCard label={`Ergebnis ${selectedYear}`} value={euroFormatter.format(yearlyIncome - yearlyExpenses)} />
      </section>

      <section className="entry-form">
        <h2>Jahresauswertung</h2>
        <div className="form-grid three compact">
          <SelectField
            label="Jahr"
            value={String(selectedYear)}
            onChange={(value) => setSelectedYear(Number(value))}
            options={availableYears.map((year) => ({ value: String(year), label: String(year) }))}
          />
          <div className="reference-grid finance-year-summary">
            <span>Gesamt: {euroFormatter.format(yearlyIncome - yearlyExpenses)}</span>
            <span>{yearlyTransactions.length} Buchungen</span>
          </div>
        </div>
      </section>

      <form className="entry-form" onSubmit={analyzeBilling}>
        <h2>Sägewerksabrechnung übernehmen</h2>
        <p className="form-note">
          Abrechnung einem Grundstück zuordnen, PDF/CSV/TXT laden oder Text einfügen. Erkannte
          Holzarten und Mengen werden als Holznutzung gespeichert und vom Vorrat des Grundstücks
          abgezogen.
        </p>
        <div className="form-grid three">
          <SelectField
            label="Grundstück"
            value={billingParcelId}
            onChange={(value) => {
              setBillingParcelId(value);
              setBillingPreview(null);
            }}
            options={state.parcels.map((parcel) => ({ value: parcel.id, label: parcel.name }))}
          />
          <Field label="Abrechnungsdatum" type="date" value={billingDate} onChange={setBillingDate} />
          <Field label="Sägewerk / Kunde" value={billingSupplier} onChange={setBillingSupplier} />
          <Field label="Rechnungs-/Belegnummer" value={billingReference} onChange={setBillingReference} />
          <label className="field">
            <span>Abrechnung laden</span>
            <input accept=".pdf,.csv,.txt,.tsv,application/pdf,text/csv,text/plain" onChange={handleBillingFileChange} type="file" />
          </label>
        </div>
        <label className="field">
          <span>Abrechnungstext</span>
          <textarea
            onChange={(event) => updateBillingText(event.target.value)}
            placeholder={'Fichte Blochholz 12,35 fm 125,00 €/fm 1.543,75\nLärche Blochholz 4,80 fm 140,00 €/fm 672,00'}
            rows="6"
            value={billingText}
          />
        </label>
        <div className="import-actions">
          <button className="save-button" type="submit">Abrechnung prüfen</button>
          <button
            className="save-button"
            disabled={isBillingImporting || !billingPreview || billingPreview.rows.length === 0}
            onClick={confirmBillingImport}
            type="button"
          >
            {isBillingImporting ? 'Abrechnung wird gespeichert' : 'Abrechnung übernehmen'}
          </button>
        </div>
        {billingStatus && <p className="status-text">{billingStatus}</p>}
        {billingPreview && (
          <section className="import-preview" aria-label="Sägewerksabrechnung Vorschau">
            <div className="billing-preview-summary">
              <span>Datum {billingPreview.billingDate}</span>
              <span>Beleg {billingReference || billingPreview.reference || '-'}</span>
              <span>Ø {euroFormatter.format(billingPreview.summary.averagePricePerFm)} / fm</span>
              <span>{billingPreview.rows.length} erkannt</span>
              <span>{formatNumber(billingPreview.rows.reduce((sum, row) => sum + row.volumeFm, 0))} fm</span>
              <span>{euroFormatter.format(billingPreview.rows.reduce((sum, row) => sum + row.amount, 0))}</span>
            </div>
            {billingPreview.rows.length > 0 && (
              <div className="billing-preview-table">
                <div className="billing-preview-row billing-preview-head">
                  <span>Holzart</span>
                  <span>Menge</span>
                  <span>Preis/fm</span>
                  <span>Erlös</span>
                </div>
                {billingPreview.rows.map((row) => (
                  <div className="billing-preview-row" key={`${row.assortment}-${row.line}`}>
                    <span>{timberAssortmentLabels[row.assortment] || row.assortment}</span>
                    <span>{formatNumber(row.volumeFm)} fm</span>
                    <span>{row.pricePerFm ? euroFormatter.format(row.pricePerFm) : '-'}</span>
                    <span>{row.amount ? euroFormatter.format(row.amount) : '-'}</span>
                  </div>
                ))}
              </div>
            )}
            {billingPreview.skipped.length > 0 && (
              <ul className="import-message-list">
                {billingPreview.skipped.slice(0, 8).map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
          </section>
        )}
      </form>

      <form className="entry-form" onSubmit={addTransaction}>
        <h2>Buchung erfassen</h2>
        <div className="form-grid three">
          <Field label="Datum" type="date" value={draft.date} onChange={(value) => setDraft({ ...draft, date: value })} />
          <SelectField label="Art" value={draft.type} onChange={(value) => setDraft({ ...draft, type: value })} options={[{ value: 'expense', label: 'Ausgabe' }, { value: 'income', label: 'Einnahme' }]} />
          <SelectField
            label="Grundstück"
            value={draft.parcelId}
            onChange={(value) => setDraft({ ...draft, parcelId: value })}
            options={[{ value: '', label: 'Nicht zugeordnet' }, ...state.parcels.map((parcel) => ({ value: parcel.id, label: parcel.name }))]}
          />
          <Field label="Kategorie" value={draft.category} onChange={(value) => setDraft({ ...draft, category: value })} />
          <Field label="Firma / Empfänger" value={draft.supplier} onChange={(value) => setDraft({ ...draft, supplier: value })} />
          <Field label="Rechnungsnummer" value={draft.invoiceNumber} onChange={(value) => setDraft({ ...draft, invoiceNumber: value })} />
          <Field label="Betrag €" type="number" value={draft.amount} onChange={(value) => setDraft({ ...draft, amount: value })} />
          <SelectField
            label="Zahlungsstatus"
            value={draft.paymentStatus}
            onChange={(value) => setDraft({ ...draft, paymentStatus: value })}
            options={[
              { value: 'offen', label: 'offen' },
              { value: 'bezahlt', label: 'bezahlt' },
              { value: 'teilbezahlt', label: 'teilbezahlt' },
            ]}
          />
          <Field label="Beschreibung" value={draft.description} onChange={(value) => setDraft({ ...draft, description: value })} />
          <Field label="Notiz" value={draft.note} onChange={(value) => setDraft({ ...draft, note: value })} />
        </div>
        <button className="save-button" type="submit">Buchung speichern</button>
      </form>

      {(state.financeDocuments || []).length > 0 && (
        <section className="entry-form">
          <h2>Kostenaufstellung aus Abrechnungen</h2>
          <div className="document-list">
            {[...(state.financeDocuments || [])]
              .sort((a, b) => b.billingDate.localeCompare(a.billingDate))
              .map((document) => (
                <article className="document-row" key={document.id}>
                  <div>
                    <span>
                      {document.billingDate} · Gst. {document.plotNumber || '-'} ·{' '}
                      {getParcelName(state.parcels, document.parcelId)}
                    </span>
                    <strong>
                      {formatNumber(document.volumeFm)} fm · Ø{' '}
                      {euroFormatter.format(document.averagePricePerFm || 0)} / fm ·{' '}
                      {euroFormatter.format(document.amount)}
                    </strong>
                    <p>
                      {document.supplier || 'Kein Sägewerk erfasst'} · Beleg {document.reference || '-'} ·{' '}
                      {document.fileName}
                    </p>
                    {document.textPreview && <p className="document-text-preview">{document.textPreview}</p>}
                  </div>
                  <button className="danger-button" onClick={() => deleteStoredDocument(document)} type="button">
                    Entfernen
                  </button>
                </article>
              ))}
          </div>
        </section>
      )}

      <section className="entry-form">
        <h2>Gewinn / Verlust je Grundstück {selectedYear}</h2>
        <div className="parcel-profit-chart" aria-label={`Gewinn und Verlust je Grundstück ${selectedYear}`}>
          {parcelFinanceRows.map((row) => {
            const percent = Math.max(4, (Math.abs(row.result) / maxParcelResult) * 100);
            const isPositive = row.result >= 0;

            return (
              <div className="parcel-profit-column" key={row.parcel.id}>
                <div className="parcel-profit-bars">
                  <div
                    className={isPositive ? 'parcel-profit-bar positive-bar' : 'parcel-profit-bar negative-bar'}
                    style={{ height: `${percent}%` }}
                    title={`${row.parcel.plotNumber || row.parcel.name}: ${euroFormatter.format(row.result)}`}
                  />
                </div>
                <strong className={isPositive ? 'positive' : 'negative'}>{euroFormatter.format(row.result)}</strong>
                <span>Gst. {row.parcel.plotNumber || '-'}</span>
              </div>
            );
          })}
        </div>
        <div className="parcel-profit-table">
          <div className="parcel-profit-table-row parcel-profit-table-head">
            <span>Grundstück</span>
            <span>Einnahmen</span>
            <span>Ausgaben</span>
            <span>Ergebnis</span>
          </div>
          {parcelFinanceRows.map((row) => (
            <div className="parcel-profit-table-row" key={row.parcel.id}>
              <span>Gst. {row.parcel.plotNumber || '-'} · {row.parcel.name}</span>
              <span>{euroFormatter.format(row.income)}</span>
              <span>{euroFormatter.format(row.expenses)}</span>
              <strong className={row.result >= 0 ? 'positive' : 'negative'}>{euroFormatter.format(row.result)}</strong>
            </div>
          ))}
        </div>
      </section>

      <div className="record-list">
        {[...yearlyTransactions].sort((a, b) => b.date.localeCompare(a.date)).map((entry) => (
          <article className="transaction-row" key={entry.id}>
            <div>
              <span>
                {entry.date} · {entry.category}
                {entry.parcelId ? ` · ${getParcelName(state.parcels, entry.parcelId)}` : ''}
              </span>
              <strong>{entry.description || (entry.type === 'income' ? 'Einnahme' : 'Ausgabe')}</strong>
              {(entry.supplier || entry.invoiceNumber || entry.paymentStatus) && (
                <span>
                  {entry.supplier || 'Keine Firma'} · Beleg {entry.invoiceNumber || '-'} ·{' '}
                  {entry.paymentStatus || 'offen'}
                </span>
              )}
            </div>
            <strong className={entry.type === 'income' ? 'positive' : 'negative'}>
              {entry.type === 'income' ? '+' : '-'} {euroFormatter.format(parseNumber(entry.amount))}
            </strong>
            <button className="danger-button" onClick={() => deleteTransaction(entry.id)} type="button">Löschen</button>
          </article>
        ))}
      </div>
    </>
  );
}

function WeatherRiskModule({ state, updateState }) {
  const [weatherStatus, setWeatherStatus] = useState('');
  const [riskRows, setRiskRows] = useState([]);
  const [lastUpdated, setLastUpdated] = useState('');
  const settings = state.weatherSettings;
  const overallRisk = riskRows.length
    ? riskRows.reduce((max, row) => Math.max(max, row.score), 0)
    : 0;
  const weekPrecipitation = riskRows.reduce((sum, row) => sum + row.precipitation, 0);
  const spruceSharePercent = getSpruceShareFactor(state) * 100;

  const updateWeatherSettings = (fieldName, value) => {
    updateState((currentState) => ({
      ...currentState,
      weatherSettings: {
        ...currentState.weatherSettings,
        [fieldName]: value,
      },
    }));
  };

  const loadWeatherForecast = async () => {
    const latitude = parseNumber(settings.latitude);
    const longitude = parseNumber(settings.longitude);

    if (!latitude || !longitude) {
      setWeatherStatus('Bitte Breitengrad und Längengrad eintragen.');
      return;
    }

    setWeatherStatus('Wetterprognose wird geladen.');

    try {
      const params = new URLSearchParams({
        forecast_days: '7',
        hourly: 'temperature_2m,relative_humidity_2m,precipitation,precipitation_probability',
        latitude: String(latitude),
        longitude: String(longitude),
        timezone: 'Europe/Vienna',
      });
      const response = await fetch(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`);

      if (!response.ok) {
        throw new Error('weather-failed');
      }

      const weatherData = await response.json();
      const rows = buildWeatherRiskRows(weatherData, state);

      setRiskRows(rows);
      setLastUpdated(new Date().toLocaleString('de-AT'));
      setWeatherStatus('Wetterprognose geladen.');
    } catch {
      setWeatherStatus('Wetterprognose konnte nicht geladen werden.');
    }
  };

  useEffect(() => {
    loadWeatherForecast();
  }, []);

  return (
    <>
      <header className="dashboard-header">
        <p className="eyebrow">Forstschutz</p>
        <h1 id="detail-title">Wetter & Käferrisiko</h1>
      </header>

      <section className="summary-grid">
        <SummaryCard label="Max. Risiko 7 Tage" value={`${formatNumber(overallRisk)} %`} />
        <SummaryCard label="Bewertung" value={getRiskLabel(overallRisk)} />
        <SummaryCard label="Regen 7 Tage" value={`${formatNumber(weekPrecipitation)} mm`} />
      </section>

      <form className="entry-form" onSubmit={(event) => {
        event.preventDefault();
        loadWeatherForecast();
      }}>
        <h2>Standort & Warndienst</h2>
        <p className="form-note">
          Die Wetterdaten kommen von Open-Meteo. Die Warndienst-Stufe stellst du nach BFW/Borkenkäfer.at
          ein; sie wird mit Wärme, Trockenheit und Fichtenanteil zum lokalen Risiko kombiniert.
        </p>
        <div className="form-grid three">
          <Field
            label="Standortname"
            value={settings.locationName}
            onChange={(value) => updateWeatherSettings('locationName', value)}
          />
          <Field
            label="Breitengrad"
            type="number"
            value={settings.latitude}
            onChange={(value) => updateWeatherSettings('latitude', value)}
          />
          <Field
            label="Längengrad"
            type="number"
            value={settings.longitude}
            onChange={(value) => updateWeatherSettings('longitude', value)}
          />
          <SelectField
            label="Warndienst-Stufe"
            value={settings.warningLevel}
            onChange={(value) => updateWeatherSettings('warningLevel', value)}
            options={[
              { value: 'niedrig', label: 'niedrig' },
              { value: 'mittel', label: 'mittel' },
              { value: 'hoch', label: 'hoch' },
            ]}
          />
          <div className="reference-grid weather-reference-grid">
            <a href={BORKENKAEFER_MONITORING_URL} rel="noreferrer" target="_blank">Borkenkäfer.at</a>
            <a href={BFW_BORKENKAEFER_INFO_URL} rel="noreferrer" target="_blank">BFW Monitoring</a>
            <a href={PHENIPS_INFO_URL} rel="noreferrer" target="_blank">PHENIPS</a>
          </div>
        </div>
        <button className="save-button" type="submit">Wetter & Risiko aktualisieren</button>
        {weatherStatus && <p className="status-text">{weatherStatus}</p>}
        {lastUpdated && <p className="status-text">Zuletzt aktualisiert: {lastUpdated}</p>}
      </form>

      <section className="entry-form">
        <h2>Risikomodell</h2>
        <div className="reference-grid">
          <span>Fichten-/Tannenanteil: {formatNumber(spruceSharePercent)} %</span>
          <span>Schwärmtemperatur: ab ca. 16,5 °C relevant</span>
          <span>Trockenstress: wenig Regen und geringe Luftfeuchte erhöhen das Risiko</span>
          <span>Warndienst: regionale Fangzahlen/PHENIPS als externer Lagefaktor</span>
        </div>
      </section>

      {riskRows.length > 0 && (
        <section className="entry-form">
          <h2>7-Tage-Prognose</h2>
          <div className="weather-risk-list">
            <div className="weather-risk-row weather-risk-head">
              <span>Datum</span>
              <span>Max °C</span>
              <span>Regen</span>
              <span>Luftfeuchte</span>
              <span>Risiko</span>
            </div>
            {riskRows.map((row) => (
              <div className={`weather-risk-row risk-${row.label}`} key={row.date}>
                <span>{row.date}</span>
                <span>{formatNumber(row.maxTemperature)} °C</span>
                <span>{formatNumber(row.precipitation)} mm</span>
                <span>{formatNumber(row.meanHumidity)} %</span>
                <strong>{formatNumber(row.score)} % · {row.label}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function getAuthErrorMessage(error) {
  switch (error?.code) {
    case 'auth/email-already-in-use':
      return 'Diese E-Mail-Adresse ist bereits registriert.';
    case 'auth/invalid-email':
      return 'Bitte eine gültige E-Mail-Adresse eingeben.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'E-Mail oder Passwort ist falsch.';
    case 'auth/weak-password':
      return 'Das Passwort muss mindestens 6 Zeichen haben.';
    case 'auth/operation-not-allowed':
      return 'E-Mail/Passwort ist in Firebase noch nicht aktiviert.';
    default:
      return 'Anmeldung fehlgeschlagen. Bitte erneut versuchen.';
  }
}

function AuthScreen() {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isRegisterMode = mode === 'register';

  const submitAuth = async (event) => {
    event.preventDefault();
    setStatus('');
    setIsSubmitting(true);

    try {
      if (isRegisterMode) {
        await registerUser({ email: email.trim(), name, password });
      } else {
        await loginUser({ email: email.trim(), password });
      }
    } catch (error) {
      setStatus(getAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="app-shell">
      <section className="dashboard auth-page" aria-labelledby="auth-title">
        <header className="dashboard-header">
          <p className="eyebrow">Demo-Forstbetrieb</p>
          <h1 id="auth-title">Mein Wald</h1>
          <p className="cloud-status">Jeder Nutzer arbeitet mit seinem eigenen Waldbestand.</p>
        </header>

        <form className="entry-form auth-panel" onSubmit={submitAuth}>
          <div className="auth-tabs" role="tablist" aria-label="Anmeldung">
            <button
              className={mode === 'login' ? 'auth-tab auth-tab-active' : 'auth-tab'}
              onClick={() => {
                setMode('login');
                setStatus('');
              }}
              type="button"
            >
              Anmelden
            </button>
            <button
              className={mode === 'register' ? 'auth-tab auth-tab-active' : 'auth-tab'}
              onClick={() => {
                setMode('register');
                setStatus('');
              }}
              type="button"
            >
              Nutzer anlegen
            </button>
          </div>

          {isRegisterMode && (
            <Field autoComplete="name" label="Benutzername" onChange={setName} required value={name} />
          )}
          <Field
            autoComplete="email"
            label="E-Mail"
            onChange={setEmail}
            required
            type="email"
            value={email}
          />
          <Field
            autoComplete={isRegisterMode ? 'new-password' : 'current-password'}
            label="Passwort"
            minLength={6}
            onChange={setPassword}
            required
            type="password"
            value={password}
          />

          <button className="save-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Bitte warten' : isRegisterMode ? 'Nutzer anlegen' : 'Anmelden'}
          </button>

          {status && <p className="status-text">{status}</p>}
        </form>
      </section>
    </main>
  );
}

function SummaryCard({ label, value }) {
  return (
    <article className="summary-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Field({ autoComplete, label, minLength, onChange, required = false, type = 'text', value }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function SelectField({ label, onChange, options, value }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

export default App;
