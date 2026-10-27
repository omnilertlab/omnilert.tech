# Compliance & Regulatory Matrix ([AUD-DLV-2], [AUD-CMP-1]..[AUD-CMP-10])

- **GDPR / ePrivacy**: Cookieless first-party analytics; zero non-essential cookies set before consent; self-service data export and erasure portal at `/privacy/my-data`.
- **Global Privacy Control**: Respects `Sec-GPC: 1` and `navigator.globalPrivacyControl` headers by suppressing all tracking.
- **Software Transparency**: Complete `THIRD_PARTY.md` and CycloneDX SBOM (`evidence/audit/sbom.cdx.json`) with zero GPL/copyleft violations.
- **Content Integrity**: All guides pass reading ease threshold (Flesch score >= 55) and content linting with zero placeholder copy.
- **Legal Gating**: Commercial flags (`enablePaidCheckout`, `enableExternalAds`) strictly gated on signed legal review file (`docs/legal-review-signed.json`).
