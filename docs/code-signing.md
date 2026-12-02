# Code signing for the GitHub release

Goal: the Windows build should not show SmartScreen's "Windows protected your PC" warning, and ideally Smart App Control should stop blocking it.

Status legend: **confirmed** = checked in a web search this session; **unverified** = from memory or not checked. Prices are in USD unless noted and change often; check the vendor page before buying.

## 0. What the two Windows checks actually want

- **Smart App Control (SAC)** is a block, not a warning. In enforcement mode, an app that Microsoft's cloud cannot classify is allowed only if it has a valid signature from a certificate chained to the Trusted Root Program ([Microsoft SAC FAQ](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003), [SAC developer overview](https://learn.microsoft.com/en-ie/windows/apps/develop/smart-app-control/overview)). Signing is therefore what gets past SAC. There is no per-app bypass for users; Microsoft's advice to developers is to sign with a valid certificate.
- **SmartScreen** is a warning that depends on reputation: the issuing CA plus the subscriber, and how many people download the file ([CA/B Forum working group minutes, Oct 2023](https://cabforum.org/2023/10/05/2023-10-05-minutes-of-the-f2f-code-signing-certificate-working-group/)). A signature alone does not remove the warning, and the minutes say there is no timeline for when reputation builds. Expect a warning for the first weeks or months under any option, including an OV certificate. (Whether EV still gives instant reputation is widely reported to have changed in 2024; **unverified** here.)

## 1. Self-signed certificate

- **Trusted only where the root is installed.** A self-signed root is not in the Microsoft Trusted Root Program, so SAC will block the build on every machine except the one where you installed the root. SmartScreen will warn. **Confirmed by the SAC rule above; the rest is standard PKI behaviour.**
- **AWS Private CA.** It can issue code-signing certificates. AWS's own walkthrough builds a root and a subordinate CA, keeps the signing key in AWS KMS, and advises against signing code certificates with the root ([AWS Security Blog, code signing with ACM Private CA and KMS](https://aws.amazon.com/blogs/security/code-signing-aws-certificate-manager-private-ca-aws-key-management-service-asymmetric-keys); [AWS Private CA docs](https://docs.aws.amazon.com/privateca/latest/userguide/PcaWelcome.html)). **Confirmed that it can issue code-signing certs. Not trusted by Windows** unless the private root is added to every user's trust store, which is not realistic for a public release. Private CA is billed monthly per CA; the amount is **unverified** (I believe several hundred dollars a month, which rules it out for a hobby release).
- **AWS Certificate Manager (ACM).** ACM's private certificates can be issued from your private CA, and ACM-issued private certificates are valid for 13 months ([search result summary](https://docs.aws.amazon.com/acm/latest/userguide/private-certificates.title.html)). **Unverified:** I believe ACM does not issue publicly trusted code-signing certificates at all, only TLS certificates. The search did not confirm this. Either way, ACM does not solve the public-trust problem.
- **Verdict:** useful for internal testing only.

## 2. Azure Trusted Signing, now called Artifact Signing

- **Name:** Microsoft has renamed Trusted Signing to Artifact Signing; the pricing model is said to be unchanged ([Azure pricing](https://azure.microsoft.com/en-us/pricing/details/trusted-signing/), [Artifact Signing](https://azure.microsoft.com/en-us/products/trusted-signing)).
- **Price (confirmed, from the Azure product page as captured):** Basic plan at about $9.99 per month for up to 5,000 signatures; about $0.005 per additional signature. A Premium tier exists at 100,000 signatures/month; its price was not captured.
- **Identity validation for an individual:** Microsoft announced in November 2024 that individual developers could sign up, with identity validation through Microsoft Entra Verified ID ([Microsoft Tech Community announcement](https://techcommunity.microsoft.com:443/t5/security-compliance-and-identity/trusted-signing-is-now-open-for-individual-developers-to-sign-up/ba-p/4273554)). A user-reported Azure message said the service was restricted to organisations in the USA and Canada with three years of history. **Unverified and possibly outdated.** Check current eligibility before choosing this option.
- **GitHub Action:** **Unverified.** I believe Microsoft publishes a signing action (`azure/trusted-signing-action` or a successor named for Artifact Signing), but I did not confirm the name or its current status.
- **Certificate type:** Artifact Signing issues short-lived certificates; SmartScreen reputation attaches to the signing identity, which is the same concern as the OV section below. **Unverified details.**

## 3. OV / EV certificates from a commercial CA (Sectigo, DigiCert, SSL.com)

- **Price:** **Unverified.** I did not search for current prices. Typical public figures I recall are roughly $200–400 per year for OV and $300–600 for EV, plus renewal. Get quotes directly.
- **Hardware requirement (confirmed).** Since 1 June 2023 the CA/Browser Forum requires code-signing private keys to be generated, stored and used in a hardware crypto module, which must meet FIPS 140-2 Level 2 or Common Criteria EAL 4+. That can be a USB token, a smart card or reader, or a cloud HSM service ([Entrust summary](https://www.entrust.com/ro/blog/2022/09/ca-browser-forum-updates-requirements-for-code-signing-certificate-private-keys); [CA/B Forum requirements](https://cabforum.org/working-groups/code-signing/requirements/)). OV and EV now have the same key-protection rules. The current baseline is v3.11.0 dated 16 June 2026, which I did not read in full.
- **Consequence for CI:** the key cannot be a `.pfx` secret in GitHub. Either the CA's cloud HSM signs in the workflow (check the CA's API or signing client), or you sign on a machine that holds the token. This is the main operational cost.
- **SmartScreen reputation** builds from the issuer and subscriber plus downloads, per the same minutes. An OV certificate from a new CA may start with no reputation. Reputation can also be sped up by submitting the file to the Microsoft Defender file submission portal, which the March 2023 minutes mention, but that can take time.
- **Verdict:** this works with SAC and removes most of the "unknown publisher" signal, but it is paid, and the reputation wait remains.

## 4. Free options for open-source projects

### SignPath Foundation (free for qualifying OSS)

- **Requirements, from SignPath's pages and projects that applied** ([SignPath open source](https://about.signpath.io/product/open-source), [SignPath terms](https://signpath.org/terms)):
  - an OSI-approved licence, not dual-licensed;
  - a public source repository;
  - no proprietary components (system libraries are exempt);
  - a fully automated build from the repo, so the release binary comes from checked-in source;
  - MFA on SignPath and on the repository for all team members;
  - upstream libraries should be signed by their maintainers, if the project ships them.
- **Publisher:** the certificate is issued to SignPath Foundation, so Windows shows SignPath Foundation as publisher, plus a required attribution line in the release.
- **Concrete gaps for this repo:**
  1. **There is no `LICENSE` file at the repo root** (checked: `ls -a` shows none). A licence must be chosen; the choice must be OSI-approved.
  2. **The release ships third-party native and managed libraries** (MonoGame, SDL2, OpenAL, FontStashSharp; `publish.ps1` bundles them into the single-file build). Those binaries are not signed by us. SignPath asks upstream maintainers to sign; the policy for unsigned bundled DLLs is **unverified**.
  3. **Content licences:** the fonts (Orbitron, Share Tech Mono) are OFL and fine. The original BMP/WAV assets and the generated art and audio need a licence that covers redistribution. Decide that before applying.
- **Cost:** free for qualifying projects, per SignPath ([terms](https://signpath.org/terms)). Application and terms are at signpath.org/apply.html; the code of conduct was marked as draft in the search results, so read the current version.

### Certum Open Source Code Signing

- **Price:** about **€69 per year** on Certum's shop ([Certum open source code signing](https://shop.certum.eu/open-source-code-signing-code.html)). The same page also lists an "Open Source Code Signing – set" bundle that includes a card reader, so read the product carefully. Third-party sites quote different figures (one lists $49.99). **Confirm on shop.certum.eu before buying.**
- **Validity:** one year per Certum's comparison table; Certum says validity periods for code-signing certificates are being shortened from March 2026 ([Certum](https://shop.certum.eu/code-signing.html)).
- **Key storage:** a smart card / token or Certum's cloud "SimplySign" option (both listed on the shop). CI signing needs the cloud option or a self-hosted runner with the token. **Unverified** which option works best with GitHub Actions.
- **Verdict:** a cheap fallback if SignPath does not accept the project.

## 5. Smart App Control, specifically

- **Requirements** ([Microsoft SAC FAQ](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003)):
  - Windows 11, version 22572 or later;
  - Smart App Control turned on: Microsoft's developer page says it needs a clean install (a device reset counts), while the FAQ says recent updates allow turning it on without one. **This source conflict is unresolved;** check on a real device;
  - availability in North America or Europe (per the developer page).
- **What it checks:** if the cloud cannot classify the app confidently, SAC checks for a valid signature from a certificate in the Trusted Root Program, and allows the app if it finds one. An unsigned app, or one with an invalid signature, is blocked.
- **Implication:** a valid signature from any publicly trusted CA is enough to get past SAC, even with no reputation. Free SignPath, Certum, OV and Artifact Signing all qualify on that test. Private CAs and self-signed certificates do not.
- **Users:** a user cannot whitelist a single app; they can turn SAC off or ask the developer to sign.

## 6. macOS and Linux

- **macOS:** requires a Developer ID certificate and notarization. The Apple Developer Program costs **$99 per year** ([Apple membership comparison](https://developer.apple.com/support/compare-memberships)). Notarization is listed as a membership benefit ([Apple programs](https://developer.apple.com/programs/whats-included/?product=WM)). The technical checklist (hardened runtime, secure timestamp, no `get-task-allow`) comes from a third-party blog, not Apple, so **verify against Apple's notarization docs** before building the pipeline. Only relevant if a macOS build is released.
- **Linux:** no signing is required to run or distribute binaries. Publish SHA-256 checksums with the release (and optionally a GPG or Sigstore signature so users can verify the download). **Unverified** that this meets user expectations, but it is standard practice for open-source Linux packages.

## Recommendation

1. **Pick a licence first** (for example MIT or Apache-2.0, both OSI-approved), add `LICENSE`, and decide the asset licence. This is needed for SignPath and for the release in any case.
2. **Apply to SignPath Foundation** (free). It needs MFA and a fully automated GitHub Actions build, which the release workflow should already have.
3. **If SignPath declines or the timeline is too long**, buy **Certum open source** (about €69/yr, confirm price) and sign through its cloud option.
4. **Do not use self-signed or private-CA certificates** for public releases.
5. **Publish SHA-256 checksums** with every release regardless.
6. **Expect a SmartScreen warning for a while** even with a valid signature; say so in the release notes.

Concrete steps for the user:

1. Choose a licence and add `LICENSE` at the repo root. Confirm the assets (art, audio, text) can be redistributed under it.
2. Create a SignPath Foundation application at signpath.org/apply.html. Enable MFA on GitHub and SignPath for every maintainer.
3. Once approved, add the SignPath project and signing policy, and note the attribution line required in the release.
4. Add the signing step to `.github/workflows/release.yml` (see below).
5. If SignPath is rejected, buy Certum open source, choose the cloud (SimplySign) option, and add its secrets.
6. After the first signed release, check Windows on a clean machine with SAC on: the build should run without the SAC block. SmartScreen will likely still warn for a time.

## Proposed change to `.github/workflows/release.yml`

**Not edited here;** Develoepr #2 is creating the workflow. The intent:

- Build and publish `bin/dotnet/Guardian.Game.exe` as now.
- Add a signing step after publish that runs only when the signing secrets exist. GitHub does not allow the `secrets` context directly in a step `if:`, so the usual pattern is:
  1. a step that copies the secret into an environment variable and writes `signing=true` to `$GITHUB_OUTPUT` when the secret is non-empty;
  2. the signing step with `if: steps.check.outputs.signing == 'true'`.
- The signing step itself depends on the provider: for SignPath, the SignPath GitHub Action (**unverified name and inputs; check SignPath's docs**); for Certum or a token, `signtool sign /fd SHA256 /tr <RFC 3161 timestamp URL> /td SHA256 /a <file>` on a runner that has the token.
- If no secrets are set, the release still ships unsigned, with checksums, and the job does not fail.

## Sources

- [Microsoft Smart App Control FAQ](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003)
- [Smart App Control developer overview](https://learn.microsoft.com/en-ie/windows/apps/develop/smart-app-control/overview)
- [Azure Trusted Signing / Artifact Signing pricing](https://azure.microsoft.com/en-us/pricing/details/trusted-signing/)
- [Trusted Signing open to individual developers (Microsoft Tech Community)](https://techcommunity.microsoft.com:443/t5/security-compliance-and-identity/trusted-signing-is-now-open-for-individual-developers-to-sign-up/ba-p/4273554)
- [SignPath open source](https://about.signpath.io/product/open-source), [SignPath terms](https://signpath.org/terms)
- [Certum open source code signing](https://shop.certum.eu/open-source-code-signing-code.html), [Certum code signing](https://shop.certum.eu/code-signing.html)
- [CA/B Forum code signing requirements](https://cabforum.org/working-groups/code-signing/requirements/)
- [CA/B Forum code signing working group minutes, Oct 2023](https://cabforum.org/2023/10/05/2023-10-05-minutes-of-the-f2f-code-signing-certificate-working-group/)
- [Entrust: CA/B Forum private-key requirements](https://www.entrust.com/ro/blog/2022/09/ca-browser-forum-updates-requirements-for-code-signing-certificate-private-keys)
- [AWS Security Blog: code signing with ACM Private CA and KMS](https://aws.amazon.com/blogs/security/code-signing-aws-certificate-manager-private-ca-aws-key-management-service-asymmetric-keys)
- [Apple Developer membership comparison](https://developer.apple.com/support/compare-memberships), [Apple programs](https://developer.apple.com/programs/whats-included/?product=WM)
