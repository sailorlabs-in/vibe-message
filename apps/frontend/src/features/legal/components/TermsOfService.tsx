import React from 'react';
import { LegalPage, type LegalSection } from './LegalPage';

const SECTIONS: LegalSection[] = [
  {
    id: 'hosted-service-overview',
    title: '1. Hosted Service Overview',
    body: (
      <>
        <p>
          The Vibe-message package may connect to a default hosted server operated by SailorLabs.in
          when no custom server URL is provided.
        </p>
        <p>
          <strong>This hosted service is provided primarily for:</strong>
        </p>
        <ul>
          <li>Students</li>
          <li>Educational use</li>
          <li>Personal projects</li>
          <li>Testing and experimentation</li>
          <li>Small applications</li>
        </ul>
      </>
    ),
  },
  {
    id: 'infrastructure-limitations',
    title: '2. Infrastructure Limitations',
    body: (
      <>
        <p>
          The hosted service currently operates on limited infrastructure and is not designed for
          large-scale production workloads.
        </p>
        <p>
          To maintain stability and availability for all users, SailorLabs.in may apply technical
          restrictions.
        </p>
      </>
    ),
  },
  {
    id: 'rate-limits',
    title: '3. Rate Limits and Usage Restrictions',
    body: (
      <>
        <p>SailorLabs.in may enforce:</p>
        <ul>
          <li>API rate limits</li>
          <li>Usage quotas</li>
          <li>Account limits</li>
          <li>Traffic restrictions</li>
        </ul>
        <p>
          <strong>Users must not attempt to bypass these restrictions.</strong>
        </p>
      </>
    ),
  },
  {
    id: 'commercial-usage',
    title: '4. Commercial Usage',
    body: (
      <>
        <p>
          Commercial applications may use the hosted service for development or small-scale usage.
        </p>
        <p>
          Organizations requiring high reliability or large-scale production use are encouraged to
          deploy their own instance of the Vibe-message server.
        </p>
      </>
    ),
  },
  {
    id: 'account-suspension',
    title: '5. Account Suspension',
    body: (
      <>
        <p>SailorLabs.in reserves the right to suspend or terminate service access if:</p>
        <ul>
          <li>Usage generates excessive system load</li>
          <li>Abuse or misuse of the platform occurs</li>
          <li>The service is used in a way that impacts system stability</li>
        </ul>
      </>
    ),
  },
  {
    id: 'self-hosting',
    title: '6. Self-Hosting',
    body: (
      <>
        <p>Users are encouraged to run their own instance of the server if they require:</p>
        <ul>
          <li>Higher performance</li>
          <li>Full control over infrastructure</li>
          <li>Production-level reliability</li>
        </ul>
        <p>
          Future containerized deployments (such as Docker images) may be provided to simplify
          self-hosting.
        </p>
      </>
    ),
  },
  {
    id: 'service-availability',
    title: '7. Service Availability',
    body: (
      <p>
        The hosted service is provided on a best-effort basis. SailorLabs.in does not guarantee
        uptime, availability, or long-term operation of the hosted server.
      </p>
    ),
  },
  {
    id: 'changes-to-the-service',
    title: '8. Changes to the Service',
    body: <p>SailorLabs.in may modify, limit, or discontinue the hosted service at any time.</p>,
  },
  {
    id: 'contact',
    title: '9. Contact',
    body: <p>For questions regarding these terms, please contact SailorLabs.in.</p>,
  },
];

/** Self-hosted installs are redirected to the hosted page by the route (pages/). */
export const TermsOfService: React.FC = () => (
  <LegalPage
    documentTitle="Terms of service: Vibe Message"
    title="Terms of Service"
    subtitle="Vibe-message Hosted Service Terms of Service"
    updated="2026"
    intro={
      <p>
        These Terms of Service govern the use of the hosted Vibe-message service operated by
        SailorLabs.in. By using the hosted service, you agree to the following terms.
      </p>
    }
    sections={SECTIONS}
  />
);
