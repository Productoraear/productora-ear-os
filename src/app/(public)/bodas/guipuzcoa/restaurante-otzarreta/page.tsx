import { permanentRedirect } from 'next/navigation';

export default function LegacyVenueRedirectPage(): never {
  permanentRedirect('/ezkertza-berria');
}
