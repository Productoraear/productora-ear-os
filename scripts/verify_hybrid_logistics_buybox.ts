import assert from 'node:assert/strict';
import {
  HUB_MENTRIDA_COORDINATES,
  HUB_MENTRIDA_ADDRESS,
  planLogisticsDispatch,
} from '../src/lib/agents/geo';
import {
  evaluateBilateralMatch,
  resolveHybridLogisticsQuote,
  resolveNearest3pProvider,
} from '../src/lib/services/marketplace/buybox-matching-engine';

console.log('🧪 Iniciando Verificación Motor Logístico Hub Méntrida Km 0 + BuyBox Desacoplado...');

// 1. Verificación de Coordenadas de Hub Méntrida
assert.equal(HUB_MENTRIDA_COORDINATES.latitude, 40.2378, 'Latitud Méntrida debe ser 40.2378');
assert.equal(HUB_MENTRIDA_COORDINATES.longitude, -4.1953, 'Longitud Méntrida debe ser -4.1953');
assert.equal(HUB_MENTRIDA_ADDRESS.postalCode, '45214', 'Código postal debe ser 45214');
console.log('✅ Coordenadas canónicas de Hub Méntrida verificadas.');

// 2. Verificación de Evento Local (Madrid, <= 150 km) -> Despacho Integrado
const madridDispatch = planLogisticsDispatch('Madrid', 60);
assert.equal(madridDispatch.dispatchMode, 'INTEGRATED_MENTRIDA_FLEET');
assert.equal(madridDispatch.technicalSoundFromMentrida, true);
console.log('✅ Despacho Madrid (60 km): Paquetizado integrado con flota Méntrida.');

// 3. Verificación de Evento Lejano (Bilbao, 440 km > 150 km) -> Despacho Desacoplado
const bilbaoQuote = resolveHybridLogisticsQuote('Bilbao', 440, 'Sonido Bizkaia S.L.');
assert.equal(bilbaoQuote.routing.dispatchMode, 'DECOUPLED_LOCAL_BUYBOX');
assert.equal(bilbaoQuote.soloArtist.travelFromMentrida, true, 'Edwin debe viajar desde Méntrida');
assert.equal(bilbaoQuote.soloArtist.distanceKm, 440, 'Distancia de Edwin debe ser 440 km');
assert.equal(bilbaoQuote.soundProvisioning.isLocalProvider, true, 'El sonido debe ser de proveedor local');
assert.equal(bilbaoQuote.soundProvisioning.vanLogisticsChargedFromToledo, false, 'No se deben cobrar portes de furgoneta desde Toledo para el sonido');
assert.equal(bilbaoQuote.soundProvisioning.providerName, 'Sonido Bizkaia S.L.');
console.log('✅ Despacho Bilbao (440 km): Edwin cotizado desde Méntrida y sonido asignado a Bizkaia sin portes de furgoneta desde Toledo.');

// 4. Verificación de Bilateral Matching Tinder & AirCover de Gala
const matchResult = evaluateBilateralMatch(
  {
    id: 'otzarreta',
    slug: 'otzarreta',
    name: 'Restaurante Otzarreta',
    category: 'fincas',
    province: 'Bizkaia',
    basePriceEur: 145,
    maxAcousticDb: 72,
  },
  {
    eventDate: '2026-09-19',
    province: 'Bizkaia',
    guestCount: 140,
    budgetEur: 25000,
    preferredCategory: 'fincas',
  },
  true
);

assert.equal(matchResult.isTwoWayMatch, true, 'Debe ser Two-Way Match');
assert.equal(matchResult.airCoverGuaranteeActive, true, 'AirCover debe estar activo');
assert.equal(matchResult.acousticMatch, true, 'Acústica debe cumplir < 75 dB');
console.log('✅ Bilateral Match Tinder + AirCover de Gala verificado (Two-Way Double Opt-In).');

// 5. Proximidad 3P real sobre 8.131 municipios + fichas verificadas
const bilbao3p = resolveNearest3pProvider({
  category: 'sonido',
  destinationText: 'Bilbao',
});
assert.ok(bilbao3p.selected !== null, 'Debe resolver un proveedor 3P real verificado para sonido en Bilbao');
assert.equal(bilbao3p.selected.verified, true, 'El proveedor 3P seleccionado debe estar verificado');
assert.ok(bilbao3p.selected.name.length > 0 && bilbao3p.selected.key.length > 0 && bilbao3p.selected.province.length > 0);
assert.equal(bilbao3p.resolvedProvinceSlug, 'vizcaya', 'Bilbao debe mapear a vizcaya en el dataset INE');
console.log(`✅ Proximidad 3P Bilbao: ${bilbao3p.selected.name} (${bilbao3p.selected.province}, ${bilbao3p.selected.distanceKm} km, tier=${bilbao3p.resolutionTier}).`);

// 6. Desacoplamiento automático en Derio (445 km) sin nombre manual
const derioQuote = resolveHybridLogisticsQuote('Derio', 445);
assert.equal(derioQuote.routing.dispatchMode, 'DECOUPLED_LOCAL_BUYBOX');
assert.equal(derioQuote.soloArtist.travelFromMentrida, true);
assert.equal(derioQuote.soundProvisioning.isLocalProvider, true);
assert.equal(derioQuote.soundProvisioning.vanLogisticsChargedFromToledo, false);
assert.ok(derioQuote.soundProvisioning.providerId && derioQuote.soundProvisioning.asin, 'Debe asignar proveedor 3P real con ID y ASIN');
console.log(`✅ Despacho automático Derio (445 km): ${derioQuote.soundProvisioning.providerName} [${derioQuote.soundProvisioning.asin}].`);

// 7. Buy Box Fallback: excluir al primer proveedor debe conmutar al siguiente
const fallback3p = resolveNearest3pProvider({
  category: 'sonido',
  destinationText: 'Bilbao',
  excludeProviderIds: [bilbao3p.selected.key],
});
assert.ok(fallback3p.selected !== null, 'Debe existir un proveedor alternativo al excluir el primero');
assert.notEqual(fallback3p.selected.key, bilbao3p.selected.key, 'excludeProviderIds debe saltar al primer candidato');
console.log(`✅ Buy Box Fallback 3P: excluido ${bilbao3p.selected.key} -> conmutado a ${fallback3p.selected.key} (${fallback3p.selected.name}).`);

// 8. Municipio no presente en CITY_KM_FROM_MENTRIDA (Barakaldo) resuelto por 8.131 municipios
const barakaldoDispatch = planLogisticsDispatch('Barakaldo');
assert.equal(barakaldoDispatch.dispatchMode, 'DECOUPLED_LOCAL_BUYBOX', 'Barakaldo (>150 km) debe activar desacoplamiento por 8.131 municipios');
assert.ok(barakaldoDispatch.distanceToMentridaKm > 150, `Distancia Barakaldo debe ser > 150 km (actual: ${barakaldoDispatch.distanceToMentridaKm})`);
console.log(`✅ Cobertura 8.131 municipios (Barakaldo): ${barakaldoDispatch.distanceToMentridaKm} km -> ${barakaldoDispatch.dispatchMode}.`);

console.log('🏆 8/8 TESTS DE ENRUTAMIENTO LOGÍSTICO, BUYBOX 3P Y BILATERAL MATCHING EXITOSOS (EXIT CODE 0)');
