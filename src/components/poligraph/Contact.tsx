import React from 'react';
import { contactView, latestTerm, longDate } from '../../lib/poligraphFormat.ts';
import type { ContactView } from '../../lib/poligraphFormat.ts';
import type { DistrictOffice, Official } from '../../lib/poligraphTypes.ts';

function honorific(official: Official): string {
  const officeId = latestTerm(official)?.office_id ?? '';
  if (/^us-senate/i.test(officeId)) return 'Sen. ';
  if (/^us-house/i.test(officeId)) return 'Rep. ';
  return '';
}

function External({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function CallButton({ official, view }: { official: Official; view: ContactView }) {
  if (!view.phone || !view.phoneHref) return null;
  const who = `${honorific(official)}${official.name}`;
  return (
    <a
      className="poligraph-call"
      href={view.phoneHref}
      aria-label={`Call ${who}'s Washington office, ${view.phone}`}
    >
      Call {view.phone}
    </a>
  );
}

function WebLink({ view }: { view: ContactView }) {
  if (view.contactForm) return <External href={view.contactForm}>Contact form (opens their site)</External>;
  if (view.website) return <External href={view.website}>Website (opens their site)</External>;
  return null;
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
      <div className="poligraph-contact-actions">
        <CallButton official={official} view={view} />
        <WebLink view={view} />
        {view.contactForm && view.website && <External href={view.website}>Website (opens their site)</External>}
      </div>
      {view.address && <p className="poligraph-contact-address">{view.address}</p>}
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

/** Compact contact row for lookup results: call, form or website. */
export function ContactCompact({ official }: { official: Official }) {
  const view = contactView(official.contact);
  if (!view || !(view.phone || view.contactForm || view.website)) return null;
  return (
    <div className="poligraph-contact-actions poligraph-contact-compact">
      <CallButton official={official} view={view} />
      <WebLink view={view} />
    </div>
  );
}
