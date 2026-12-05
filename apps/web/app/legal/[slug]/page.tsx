import { notFound } from "next/navigation";
import { MarketingChrome } from "@/components/MarketingChrome";

const DOCS: Record<string, { title: string; updated: string; sections: { h: string; p: string }[] }> = {
  terms: {
    title: "Terms of Service",
    updated: "Draft — placeholder text pending final legal review.",
    sections: [
      { h: "1. The service", p: "Numora Cloud provides virtual phone numbers for SMS and voice, together with a customer dashboard, wallet billing and a developer API. Numbers are supplied through licensed carrier partners (including Telnyx and Twilio) and remain subject to those carriers' network rules and to the telecom regulations of the number's country." },
      { h: "2. Accounts", p: "You must provide accurate information and verify your email address before purchasing numbers. You are responsible for activity under your account, your API keys and your webhook endpoints. Some countries and use cases require identity verification before a number can be activated." },
      { h: "3. Billing", p: "Numbers are billed monthly in advance plus any setup fee shown at checkout. Usage (outbound SMS, inbound SMS where charged, and voice minutes) is charged from your wallet at the published rates. All charges are recorded in your wallet ledger. Unpaid subscriptions may be suspended and numbers released after a grace period." },
      { h: "4. Acceptable use", p: "You may not use the service for spam, fraud, harassment, impersonation, or any unlawful purpose, and you must comply with applicable messaging and calling laws (including consent requirements) in the countries you contact. Violations may lead to suspension without notice." },
      { h: "5. Availability", p: "Number availability is provided by carrier partners in real time; a number shown in search results is not guaranteed until an order completes. If provisioning fails after payment, the charge is refunded to your wallet automatically." },
      { h: "6. Liability", p: "The service is provided \"as is\" to the maximum extent permitted by law. Our aggregate liability is limited to the amounts you paid in the three months before the claim." },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    updated: "Draft — placeholder text pending final legal review.",
    sections: [
      { h: "1. What we collect", p: "Account details (name, email), billing records, the numbers you rent, and the message and call metadata needed to operate the service (sender, recipient, timestamps, delivery status, duration). Message content is stored so your inbox works; call recording is disabled by default." },
      { h: "2. How we use it", p: "To provide and bill the service, prevent fraud and abuse, comply with carrier and legal obligations, and communicate with you about your account. We do not sell your personal data." },
      { h: "3. Sharing", p: "We share data with the carrier partners that provision your numbers and carry your traffic, with our payment processor for card payments, and with authorities where legally required." },
      { h: "4. Retention", p: "Billing and ledger records are kept for accounting and legal compliance. Message and call records are retained while your account is active; you can contact support about deletion requests, subject to legal retention duties." },
      { h: "5. Your rights", p: "You may request access, correction or deletion of your personal data via support, subject to applicable law." },
    ],
  },
  refund: {
    title: "Refund Policy",
    updated: "Draft — placeholder text pending final legal review.",
    sections: [
      { h: "1. Failed provisioning", p: "If a number order is charged but cannot be provisioned, the full charge is refunded to your wallet automatically — you never pay for a number you did not receive." },
      { h: "2. Wallet top-ups", p: "Unused wallet balance from card top-ups can be refunded to the original payment method on request, minus any amounts already spent. Wallet refunds are processed by our support and finance team." },
      { h: "3. Monthly renewals", p: "Monthly number fees are charged in advance and are generally non-refundable once the renewal period has started. Releasing a number stops future renewals; it does not refund the current period." },
      { h: "4. Usage charges", p: "Per-message and per-minute usage charges for traffic that was actually carried are non-refundable. Charges caused by a platform error are credited back to your wallet." },
    ],
  },
  "acceptable-use": {
    title: "Acceptable Use Policy",
    updated: "Draft — placeholder text pending final legal review.",
    sections: [
      { h: "1. Prohibited content", p: "No spam or unsolicited bulk messaging, phishing, fraud, threats, harassment, or content that is unlawful in the sender's or recipient's country." },
      { h: "2. Consent", p: "You must have the recipient's consent where required (for example under the US TCPA or similar laws) and must honor opt-out requests immediately." },
      { h: "3. Sender identity", p: "You may not impersonate another person or business, spoof sender identities, or use numbers to evade blocks or enforcement." },
      { h: "4. Enforcement", p: "We and our carrier partners may suspend numbers or accounts that violate this policy, and may report unlawful activity to authorities." },
    ],
  },
};

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = DOCS[slug];
  if (!doc) notFound();
  return (
    <MarketingChrome>
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <h1 className="text-4xl font-black text-white">{doc.title}</h1>
        <p className="mt-2 text-sm text-amber-300">{doc.updated}</p>
        <div className="mt-8 space-y-6">
          {doc.sections.map((s) => (
            <div key={s.h}>
              <h2 className="text-lg font-semibold text-white">{s.h}</h2>
              <p className="mt-2 text-sm leading-relaxed text-mist">{s.p}</p>
            </div>
          ))}
        </div>
      </section>
    </MarketingChrome>
  );
}
