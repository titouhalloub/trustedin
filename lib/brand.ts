// Who stands behind the product. Set `parent` to null to show Trustedin as a standalone brand
// (the public landing page then hides every Digital Trendz mention).
export interface ParentBrand {
  name: string;
  url: string;
  tagline: string;
  description: string;
  contactEmail: string;
}

export const BRAND: { name: string; parent: ParentBrand | null } = {
  name: 'Trustedin',
  parent: {
    name: 'Digital Trendz',
    url: 'https://www.digitaltrendz.net',
    tagline: 'Re-define Business Intelligence',
    description:
      'Digital Trendz is a business intelligence consulting and data analytics company. Trustedin brings the same data-driven approach to professional trust: evidence you can check, instead of claims you have to believe.',
    contactEmail: 'contact@digitaltrendz.net',
  },
};
