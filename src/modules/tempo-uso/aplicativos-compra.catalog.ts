export type AplicativoCompra = Readonly<{
  packageId: string;
  nomeApp: string;
}>;

// Original catalog for schema-2 snapshots, which require an exact package set.
export const APLICATIVOS_COMPRA_SNAPSHOT_V1: readonly AplicativoCompra[] = Object.freeze([
  {
    packageId: 'com.shopee.br',
    nomeApp: 'Shopee',
  },
  {
    packageId: 'com.mercadolibre',
    nomeApp: 'Mercado Livre',
  },
  {
    packageId: 'com.zzkko',
    nomeApp: 'SHEIN',
  },
]);

// Canonical source for the current collector. Keep within 30 packages per day.
// New package IDs are verified against each publisher's Google Play listing.
export const APLICATIVOS_COMPRA: readonly AplicativoCompra[] = Object.freeze([
  ...APLICATIVOS_COMPRA_SNAPSHOT_V1,
  { packageId: 'com.amazon.mShop.android.shopping', nomeApp: 'Amazon Shopping' },
  { packageId: 'com.alibaba.aliexpresshd', nomeApp: 'AliExpress' },
  { packageId: 'com.einnovation.temu', nomeApp: 'Temu' },
  { packageId: 'com.luizalabs.mlapp', nomeApp: 'Magalu' },
  { packageId: 'com.b2w.americanas', nomeApp: 'Americanas' },
  { packageId: 'com.novapontocom.casasbahia', nomeApp: 'Casas Bahia' },
  { packageId: 'br.com.lojasrenner', nomeApp: 'Renner' },
  { packageId: 'br.com.cea.appb2c', nomeApp: 'C&A' },
  { packageId: 'br.com.riachuelo.app', nomeApp: 'Riachuelo' },
  { packageId: 'br.com.brainweb.ifood', nomeApp: 'iFood' },
  { packageId: 'com.grability.rappi', nomeApp: 'Rappi' },
  { packageId: 'com.vanuatu.aiqfome', nomeApp: 'aiqfome' },
  { packageId: 'br.com.carrefour', nomeApp: 'Carrefour' },
  { packageId: 'br.com.paodeacucarmais', nomeApp: 'Pão de Açúcar Mais' },
  { packageId: 'com.daki', nomeApp: 'Daki' },
  { packageId: 'com.cerveceriamodelo.modelonow', nomeApp: 'Zé Delivery' },
  { packageId: 'br.com.netshoes.app', nomeApp: 'Netshoes' },
  { packageId: 'br.com.sbf.centauro', nomeApp: 'Centauro' },
  { packageId: 'com.boticario.mobile', nomeApp: 'O Boticário' },
  { packageId: 'latam.sephora.sephorabr', nomeApp: 'Sephora' },
  { packageId: 'br.com.kabum.webviewapp', nomeApp: 'KaBuM!' },
  { packageId: 'br.com.madeiramadeira', nomeApp: 'MadeiraMadeira' },
  { packageId: 'br.com.enjoei.app', nomeApp: 'Enjoei' },
  { packageId: 'com.schibsted.bomnegocio.androidApp', nomeApp: 'OLX' },
  { packageId: 'br.com.drogaraia', nomeApp: 'Droga Raia' },
  { packageId: 'br.com.drogasil', nomeApp: 'Drogasil' },
  { packageId: 'br.com.petz', nomeApp: 'Petz' },
]);

const aplicativosPorPackageId = new Map(
  APLICATIVOS_COMPRA.map((aplicativo) => [
    aplicativo.packageId,
    aplicativo,
  ]),
);

export function encontrarAplicativoCompra(packageId: string) {
  return aplicativosPorPackageId.get(packageId);
}
