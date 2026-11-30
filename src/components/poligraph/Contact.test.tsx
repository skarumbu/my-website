import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { ContactCompact, ContactSection } from './Contact.tsx';
import { contactView, telHref } from '../../lib/poligraphFormat.ts';
import type { Contact, Official } from '../../lib/poligraphTypes.ts';

const EMPTY: Contact = {
  phone: null, address: null, website: null, contact_form: null,
  district_offices: [], district_offices_as_of: null, social: [],
};

const FULL: Contact = {
  phone: '(202) 224-6542',
  address: '1 Senate Office Building, Washington, DC 20510',
  website: 'https://sen.example.gov/',
  contact_form: 'https://sen.example.gov/contact',
  district_offices: [
    { city: 'Cullman', state: 'AL', address: '1 Main St', suite: 'Suite 2', zip: '35055', phone: '256-555-0100' },
    { city: 'Mobile', state: 'AL', address: '2 Bay St', suite: null, zip: '36602', phone: null },
  ],
  district_offices_as_of: '2026-07-12',
  social: [
    { platform: 'x', handle: 'SenX', url: 'https://x.com/SenX' },
    { platform: 'bluesky', handle: 'senx.bsky.social', url: 'https://bsky.app/profile/senx.bsky.social' },
  ],
};

function official(contact?: Contact | null, officeId = 'us-senate-al'): Official {
  const o: Official = {
    id: 'o_1', name: 'Xavier Senator', party: 'D', level: 'federal', photo_url: null, current: true,
    terms: [{ office_id: officeId, title: 'U.S. Senator', kind: 'legislator', jurisdiction: 'us', district: null, start: '2021-01-03', end: null }],
  };
  if (contact !== undefined) o.contact = contact;
  return o;
}

describe('telHref', () => {
  it('builds tel: from digits only', () => {
    expect(telHref('(202) 224-6542')).toBe('tel:2022246542');
    expect(telHref('256-555-0100')).toBe('tel:2565550100');
    expect(telHref('')).toBeNull();
    expect(telHref(null)).toBeNull();
  });
});

describe('ContactSection', () => {
  it('renders every part from full data', () => {
    render(<ContactSection official={official(FULL)} />);
    expect(screen.getByRole('heading', { name: 'Contact' })).toBeInTheDocument();
    const call = screen.getByRole('link', { name: "Call Sen. Xavier Senator's Washington office, (202) 224-6542" });
    expect(call).toHaveAttribute('href', 'tel:2022246542');
    const form = screen.getByRole('link', { name: /Contact form/ });
    expect(form).toHaveAttribute('href', 'https://sen.example.gov/contact');
    expect(form).toHaveAttribute('target', '_blank');
    expect(form).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: /^Website/ })).toHaveAttribute('href', 'https://sen.example.gov/');
    expect(screen.getByText('1 Senate Office Building, Washington, DC 20510')).toBeInTheDocument();
    expect(screen.getByText('District offices (2)')).toBeInTheDocument();
    expect(screen.getByText('District offices as of Jul 12, 2026 — confirm on their website')).toBeInTheDocument();
    expect(screen.getByText('Cullman')).toBeInTheDocument();
    expect(screen.getByText('1 Main St, Suite 2, Cullman, AL 35055')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Cullman office, 256-555-0100/ })).toHaveAttribute('href', 'tel:2565550100');
    const x = screen.getByRole('link', { name: 'X @SenX' });
    expect(x).toHaveAttribute('href', 'https://x.com/SenX');
    expect(x).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'Bluesky @senx.bsky.social' })).toBeInTheDocument();
    // The Mobile office has no phone: no tel link for it.
    expect(screen.getAllByRole('link', { name: /office, / })).toHaveLength(2);
  });

  it('shows Website when there is no contact form, and omits the as-of phrase when the date is null', () => {
    render(<ContactSection official={official({ ...FULL, contact_form: null, district_offices_as_of: null })} />);
    expect(screen.getByRole('link', { name: /^Website/ })).toHaveAttribute('href', 'https://sen.example.gov/');
    expect(screen.queryByRole('link', { name: /Contact form/ })).toBeNull();
    expect(screen.getByText('District offices (2)')).toBeInTheDocument();
    expect(screen.queryByText(/District offices as of/)).toBeNull();
  });

  it('hides empty parts', () => {
    render(<ContactSection official={official({ ...EMPTY, website: 'https://h.example.gov/' }, 'us-house-al-4')} />);
    expect(screen.getByRole('link', { name: /^Website/ })).toBeInTheDocument();
    expect(screen.queryByText(/^Call /)).toBeNull();
    expect(screen.queryByText(/District offices/)).toBeNull();
    expect(screen.queryByLabelText('Social media')).toBeNull();
  });

  it.each([[null], [undefined], [EMPTY]])('renders nothing for %p contact', (c) => {
    const { container } = render(<ContactSection official={official(c as Contact | null | undefined)} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('never renders non-http(s) URLs as links', () => {
    const bad: Contact = {
      ...EMPTY,
      website: 'javascript:alert(1)',
      contact_form: 'data:text/html,hi',
      social: [
        { platform: 'x', handle: 'a', url: 'javascript:alert(2)' },
        { platform: 'facebook', handle: 'b', url: 'ftp://x.example/b' },
        { platform: 'youtube', handle: 'c', url: 'https://youtube.com/c' },
      ],
    };
    const { container } = render(<ContactSection official={official(bad)} />);
    const hrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['https://youtube.com/c']);
    expect(contactView({ ...EMPTY, website: 'javascript:alert(1)' })).toBeNull();
  });

  it('drops unknown social platforms', () => {
    const { container } = render(
      <ContactSection official={official({ ...EMPTY, social: [{ platform: 'myspace', handle: 'z', url: 'https://myspace.com/z' }] })} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the President with White House links only', () => {
    render(
      <ContactSection
        official={official({ ...EMPTY, website: 'https://www.whitehouse.gov/', contact_form: 'https://www.whitehouse.gov/contact/' }, 'us-president')}
      />,
    );
    expect(screen.getByRole('link', { name: /Contact form/ })).toHaveAttribute('href', 'https://www.whitehouse.gov/contact/');
    expect(screen.queryByText(/^Call /)).toBeNull();
  });
});

describe('ContactCompact', () => {
  it('shows Call and the form link, without district offices, address or social', () => {
    render(<ContactCompact official={official(FULL)} />);
    expect(screen.getByRole('link', { name: /Call Sen. Xavier Senator's Washington office/ })).toHaveAttribute('href', 'tel:2022246542');
    expect(screen.getByRole('link', { name: /Contact form/ })).toBeInTheDocument();
    expect(screen.queryByText(/District offices/)).toBeNull();
    expect(screen.queryByText(/Senate Office Building/)).toBeNull();
    expect(screen.queryByRole('link', { name: /@SenX/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Website/ })).toBeNull();
  });

  it('renders nothing when missing, null, or only offices/social', () => {
    const only: Contact = { ...EMPTY, district_offices: FULL.district_offices, social: FULL.social };
    for (const c of [undefined, null, only]) {
      const { container, unmount } = render(<ContactCompact official={official(c)} />);
      expect(within(container).queryByRole('link')).toBeNull();
      unmount();
    }
  });
});
