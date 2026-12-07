import { permanentRedirect } from 'next/navigation';

/**
 * Redirección permanente 308 desde el slug legacy `/otzarreta` hacia el slug
 * canónico definitivo `/ezkertza-berria` (Restaurante Ezkertza Berria, Derio).
 */
export default function OtzarretaLegacyPermanentRedirectPage(): never {
  permanentRedirect('/ezkertza-berria');
}
