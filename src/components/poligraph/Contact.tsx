import React from 'react';
import { contactView, displayHost, latestTerm, longDate } from '../../lib/poligraphFormat.ts';
import type { ContactView } from '../../lib/poligraphFormat.ts';
import type { DistrictOffice, Official } from '../../lib/poligraphTypes.ts';

function honorific(official: Official): string {
  const officeId = latestTerm(official)?.office_id ?? '';
  if (/^us-senate/i.test(officeId)) return 'Sen. ';
  if (/^us-house/i.test(officeId)) return 'Rep. ';
  return '';
}

type IconName = 'phone' | 'write' | 'globe' | 'building' | 'external';

const ICON_PATHS: Record<IconName, React.ReactNode> = {
  phone: (
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z" />
  ),
  write: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-10 6L2 7" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" />
    </>
  ),
  building: (
    <>
      <path d="M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M2 10h20L12 3 2 10Z" />
    </>
  ),
  external: <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />,
};

/** Small decorative stroke icon; always hidden from assistive tech. */
function Icon({ name, className = 'poligraph-icon' }: { name: IconName; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

/** Off-site link: new tab, no opener, short visible text, "(opens their site)" for screen readers. */
function External({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      <span className="poligraph-link-text">{children}</span>
      <span className="poligraph-sr-only"> (opens their site)</span>
      <Icon name="external" className="poligraph-icon-external" />
    </a>
  );
}

function callLabel(official: Official, phone: string): string {
  return `Call ${honorific(official)}${official.name}'s Washington office, ${phone}`;
}

function Row({ icon, label, children }: { icon: IconName; label: string; children: React.ReactNode }) {
  return (
    <div className="poligraph-contact-row">
      <dt>
        <Icon name={icon} />
        <span className="poligraph-contact-label">{label}</span>
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

function ContactList({ official, view }: { official: Official; view: ContactView }) {
  if (!(view.phone || view.contactForm || view.website || view.address)) return null;
  return (
    <dl className="poligraph-contact-list">
      {view.phone && view.phoneHref && (
        <Row icon="phone" label="Phone">
          <a href={view.phoneHref} aria-label={callLabel(official, view.phone)}>
            <span className="poligraph-link-text">{view.phone}</span>
          </a>
        </Row>
      )}
      {view.contactForm && (
        <Row icon="write" label="Write">
          <External href={view.contactForm}>Contact form</External>
        </Row>
      )}
      {view.website && (
        <Row icon="globe" label="Website">
          <External href={view.website}>{displayHost(view.website)}</External>
        </Row>
      )}
      {view.address && (
        <Row icon="building" label="DC office">
          <span className="poligraph-contact-address">{view.address}</span>
        </Row>
      )}
    </dl>
  );
}

function officeLine(o: DistrictOffice): string {
  const place = [o.city, o.state].filter(Boolean).join(', ');
  const street = [o.address, o.suite].filter(Boolean).join(', ');
  return [street, [place, o.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

function Offices({ view, official }: { view: ContactView; official: Official }) {
  if (view.offices.length === 0) return null;
  return (
    <details className="poligraph-offices">
      <summary>District offices ({view.offices.length})</summary>
      {view.officesAsOf && (
        <p className="poligraph-note">
          District offices as of {longDate(view.officesAsOf)} — confirm on their website
        </p>
      )}
      <ul>
        {view.offices.map((o, i) => {
          const phone = o.phone ? o.phone.trim() : '';
          const digits = phone.replace(/\D/g, '');
          return (
            <li key={i}>
              {o.city && <strong>{o.city}</strong>}
              <span className="poligraph-office-address">{officeLine(o)}</span>
              {digits.length >= 7 && (
                <a
                  className="poligraph-office-tel"
                  href={`tel:${digits}`}
                  aria-label={`Call ${honorific(official)}${official.name}'s ${o.city ?? 'district'} office, ${phone}`}
                >
                  {phone}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** Full contact section for the record page. Renders nothing when there is nothing to show. */
export function ContactSection({ official }: { official: Official }) {
  const view = contactView(official.contact);
  if (!view) return null;
  return (
    <section className="poligraph-contact" aria-labelledby="poligraph-contact-heading">
      <h2 id="poligraph-contact-heading">Contact</h2>
      <ContactList official={official} view={view} />
      <Offices view={view} official={official} />
      {view.social.length > 0 && (
        <ul className="poligraph-social" aria-label="Social media">
          {view.social.map((s) => (
            <li key={`${s.platform}-${s.url}`}>
              <External href={s.url}>
                {s.label}
                {s.handle ? ` @${s.handle.replace(/^@/, '')}` : ''}
              </External>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Compact contact line for lookup results: call, then the form or (failing that) the website. */
export function ContactCompact({ official }: { official: Official }) {
  const view = contactView(official.contact);
  if (!view || !(view.phone || view.contactForm || view.website)) return null;
  const web = view.contactForm ?? view.website;
  return (
    <div className="poligraph-contact-compact">
      {view.phone && view.phoneHref && (
        <a href={view.phoneHref} aria-label={callLabel(official, view.phone)}>
          Call {view.phone}
        </a>
      )}
      {view.phone && view.phoneHref && web && <span className="poligraph-contact-sep" aria-hidden="true">·</span>}
      {web && <External href={web}>{view.contactForm ? 'Contact form' : 'Website'}</External>}
    </div>
  );
}
