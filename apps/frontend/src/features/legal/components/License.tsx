import React from 'react';
import { LegalPage, type LegalSection } from './LegalPage';

const SECTIONS: LegalSection[] = [
  {
    id: 'source-code-availability',
    title: '1. Source Code Availability',
    body: (
      <p>
        The source code of the Software is publicly available. You are permitted to view, clone,
        copy, and modify the Software for personal, educational, research, or commercial use,
        subject to the terms of this license.
      </p>
    ),
  },
  {
    id: 'permitted-use',
    title: '2. Permitted Use',
    body: (
      <>
        <p>You may:</p>
        <ul>
          <li>Use the Software in personal or educational projects</li>
          <li>Use the Software in commercial applications</li>
          <li>Modify the Software</li>
          <li>Deploy the Software on infrastructure you control</li>
          <li>Integrate the Software into your own applications or services</li>
          <li>Operate private instances of the server for internal or application-specific use</li>
        </ul>
      </>
    ),
  },
  {
    id: 'self-hosting',
    title: '3. Self-Hosting',
    body: (
      <p>
        You are permitted to deploy and operate your own instance of the Software on infrastructure
        you control. This includes use within private systems, internal company tools, or
        applications built using the Software.
      </p>
    ),
  },
  {
    id: 'public-service-restriction',
    title: '4. Public Service Restriction',
    body: (
      <>
        <p>
          You may not use the Software to operate or offer a public hosted service that competes
          with the official Vibe-message service operated by SailorLabs.in.
        </p>
        <p>
          <strong>Prohibited activities include:</strong>
        </p>
        <ul>
          <li>Providing the Software as a hosted notification platform</li>
          <li>Selling or distributing access to a public Vibe-message server</li>
          <li>Offering the Software as a standalone SaaS platform</li>
          <li>Running a public instance intended for third-party usage</li>
        </ul>
      </>
    ),
  },
  {
    id: 'redistribution-restrictions',
    title: '5. Redistribution Restrictions',
    body: (
      <>
        <p>
          You may not sell or distribute the Software itself as a standalone product. Redistribution
          of the Software outside your organization is not permitted except through contributions to
          the official repository.
        </p>
        <p>
          Forks created solely for contributing improvements back to the official repository are
          allowed.
        </p>
      </>
    ),
  },
  {
    id: 'attribution',
    title: '6. Attribution',
    body: (
      <>
        <p>Applications using the Software should include reasonable attribution to:</p>
        <p>
          <strong>Vibe-message by SailorLabs.in</strong>
        </p>
      </>
    ),
  },
  {
    id: 'disclaimer-of-warranty',
    title: '7. Disclaimer of Warranty',
    body: (
      <p className="text-sm">
        THE SOFTWARE IS PROVIDED &quot;AS IS&quot;, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
        IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
        PARTICULAR PURPOSE, AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS
        BE LIABLE FOR ANY CLAIM, DAMAGES, OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
        TORT, OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
        OTHER DEALINGS IN THE SOFTWARE.
      </p>
    ),
  },
];

/** Self-hosted installs are redirected to the hosted page by the route (pages/). */
export const License: React.FC = () => (
  <LegalPage
    documentTitle="License: Vibe Message"
    title="License Agreement"
    subtitle="SailorLabs Source Available License (SSAL) v1.0"
    intro={
      <>
        <p>
          <strong>Copyright (c) 2026 SailorLabs.in</strong>
        </p>
        <p>
          This license applies to the software project &quot;Vibe-message&quot;, including its
          client package, server components, and related source code (collectively referred to as
          the &ldquo;Software&rdquo;).
        </p>
      </>
    }
    sections={SECTIONS}
  />
);
