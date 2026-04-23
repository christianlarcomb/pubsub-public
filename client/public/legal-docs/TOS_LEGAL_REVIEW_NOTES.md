# Terms of Service - Legal Review Notes

**Document Purpose:** Supplemental guide for legal counsel reviewing PubSub's Terms of Service  
**Primary Document:** TERMS_OF_SERVICE.md  
**Status:** Draft - Requires Attorney Review  
**Last Updated:** February 11, 2026

---

## Overview

This document highlights sections in the Terms of Service that require licensed legal counsel review before production deployment. These sections involve complex legal considerations, state-specific compliance requirements, or potential liability risks.

**Engagement Recommendation:**  
Seek Delaware-licensed attorney with expertise in:
- Technology/Internet law (Section 230 CDA, DMCA safe harbor)
- Consumer protection (state refund/subscription laws)
- Payment processing compliance
- Content moderation & platform liability
- Tax law (1099-NEC reporting)

---

## High-Priority Sections (Review First)

### 1. Entity & Contracting Party Clarification (Section 1.1)

**Issue:** Ensuring clear separation between operating entity and IP holder.

**Current Language:**
- Users contract with **PubSub LLC** (Delaware) - operating entity
- **PubSub Global Inc.** (nonprofit) owns IP, licenses to LLC under AGPLv3
- Global Inc. is NOT party to user agreements

**Review Needed:**
- Confirm this structure is legally sound
- Verify no unintended liability flows to Global Inc.
- Ensure AGPLv3 licensing relationship is properly disclosed

---

### 2. Geographic Restrictions & OFAC Compliance (Section 3.2)

**Issue:** US-only service with OFAC sanctions compliance.

**Current Language:**
- US residents only
- VPN usage to bypass prohibited
- OFAC compliance language included
- No technical IP blocking (currently)

**Review Needed:**
- Confirm OFAC compliance language is sufficient
- Verify enforceability of VPN prohibition without technical enforcement
- State-specific considerations for US territories

---

### 3. Refunds & State Law Compliance (Section 4.1)

**Issue:** State-specific consumer protection laws (CA, NY).

**Current Language:**
- General rule: No refunds (alpha risk acceptance)
- **CA exception:** Pro-rated refunds on cancellation
- **NY exception:** 30-day full refund window
- Technical failures: Refunds when service not delivered
- Fraudulent charges: Refunds with verification

**Review Needed:**
- Verify CA Civil Code §1694.5 compliance (continuous service cancellation)
- Verify NY General Business Law §527 compliance
- Check other state-specific refund requirements (MA, IL, etc.)
- Confirm "alpha risk acceptance" language provides adequate protection

---

### 4. Arbitration & Class Action Waiver (Section 6.3)

**Issue:** State-specific arbitration requirements and enforceability.

**Current Language:**
- JAMS arbitration (Delaware law applies)
- Venue: Delaware OR user's state (user choice)
- CA residents: 30-day opt-out right
- Small claims court exception
- Class action waiver

**Review Needed:**
- Confirm CA opt-out procedure complies with CA case law
- Verify severability clause language is sufficient
- Check if additional state-specific exceptions needed
- Ensure JAMS fee-splitting complies with consumer protection laws
- Review recent Supreme Court rulings on class action waivers

---

### 5. Indemnification & CSAM Reporting (Section 7)

**Issue:** Balancing user indemnification with mandatory CSAM reporting.

**Current Language:**
- Users indemnify PubSub for ToS violations and illegal content
- **Exception:** Content we're legally required to report (CSAM per 18 U.S.C. § 2258A)
- Reporting obligations supersede indemnification

**Review Needed:**
- Confirm CSAM exception properly balances obligations
- Verify no conflicts with mandatory reporting requirements
- Ensure sufficient protection for good-faith NCMEC reports
- Check if other mandatory reporting exceptions needed (terrorism, etc.)

---

### 6. UGC License Scope (Section 8.3)

**Issue:** License scope must be sufficient but not overreaching.

**Current Language:**
- Worldwide, non-exclusive, royalty-free, sublicensable
- Permitted: Platform operation, service provision, promotion
- Prohibited: Paid ads without consent, selling to third parties
- License terminates on deletion (except 90-day cache)

**Review Needed:**
- Confirm "platform promotion" language is sufficiently limited
- Verify sublicense rights are necessary and defensible
- Check license termination provisions align with technical reality
- Ensure compliance with state right-of-publicity laws

---

### 7. DMCA Safe Harbor Compliance (Section 9)

**Issue:** Qualifying for DMCA Section 512(c) safe harbor.

**Current Language:**
- Designated agent: legal@pubsubllc.com, 8 The Grn, STE B, Dover, DE 19901
- Valid takedown notice requirements (17 U.S.C. § 512(c)(3))
- Counter-notice procedure
- Repeat infringer policy: 3 strikes = permanent ban
- **NOTE:** Agent must be registered with US Copyright Office ($6 fee)

**Review Needed:**
- Verify all safe harbor requirements are met
- Confirm repeat infringer policy is sufficient
- Ensure takedown/counter-notice procedures comply with statute
- **ACTION REQUIRED:** Register designated agent with Copyright Office before launch

---

### 8. Creator Payouts & Tax Reporting (Section 5.2)

**Issue:** 1099-NEC reporting, independent contractor classification, backup withholding.

**Current Language:**
- Not currently enabled (alpha status)
- When enabled: $100 minimum, Stripe Connect ACH
- 1099-NEC for US creators earning ≥$600 annually
- Independent contractor status (NOT employees)
- W-9 required before first payout
- 24% backup withholding if incorrect/missing TIN

**Review Needed:**
- Verify independent contractor classification is defensible
- Confirm 1099-NEC reporting procedures are correct
- Check state tax withholding requirements
- Ensure backup withholding procedures comply with IRS regulations
- Review escheatment obligations for unclaimed creator earnings

---

### 9. Chargebacks Policy (Section 5.4)

**Issue:** Zero-tolerance policy enforceability.

**Current Language:**
- Chargebacks prohibited - immediate permanent ban
- All services revoked, earnings forfeited
- Exceptions: Stolen card (police report), PubSub billing errors

**Review Needed:**
- Verify enforceability across states (some states prohibit retaliatory policies)
- Confirm exceptions provide adequate consumer protection
- Check if policy violates payment processor (Stripe) terms
- Ensure forfeiture of earnings is legally defensible

---

### 10. Minor Appearance Exception (Section 10.2.5)

**Issue:** Balancing family content with child safety.

**Current Language:**
- General rule: Minors should NOT be focus of Content
- Family content exception: Incidental appearance allowed if wholesome, parent/guardian present
- Case-by-case review reserved
- COPPA compliance required

**Review Needed:**
- Verify exception is sufficiently protective of children
- Confirm COPPA compliance language is adequate
- Check if additional parental consent mechanisms needed
- Ensure case-by-case review process has documented guidelines

---

## Medium-Priority Sections (Review After High-Priority)

### 11. Adult Content Prohibition (Section 10.2.1)

**Issue:** Clarity and enforceability of prohibition.

**Review Needed:**
- Confirm prohibition language is clear and enforceable
- Verify no conflicts with protected speech (artistic expression)

---

### 12. Regulated Verticals (Section 10.4)

**Issue:** Avoiding complex compliance in regulated industries.

**Review Needed:**
- Verify list of prohibited industries is complete
- Confirm prohibition is enforceable (may limit some legal speech)

---

### 13. Payment Processor Integration (Section 4.6)

**Issue:** Stripe Terms incorporation by reference.

**Review Needed:**
- Verify Stripe Terms URL is current and stable
- Confirm incorporation by reference is sufficient

---

### 14. Alpha/Beta Disclaimers (Section 13.1)

**Issue:** Limiting liability for pre-release software.

**Review Needed:**
- Confirm disclaimers provide adequate liability protection
- Verify no conflicts with consumer protection laws

---

### 15. Limitation of Liability (Section 16)

**Issue:** State law variances on liability caps.

**Review Needed:**
- Verify 6-month liability cap is enforceable across states
- Check if state laws require different treatment (e.g., NJ, LA)
- Confirm all-caps formatting is acceptable

---

## Pre-Deployment Checklist

**Before launching with these Terms, complete the following:**

### Registration & Setup
- [ ] Register DMCA designated agent with US Copyright Office ($6, online)
- [ ] Activate email addresses: legal@, appeals@, contact@pubsubllc.com
- [ ] Verify physical address is accessible for legal mail
- [ ] Coordinate with tax counsel on 1099-NEC procedures
- [ ] Set up Stripe Connect for future creator payouts

### Legal Review
- [ ] All high-priority sections reviewed and approved by counsel
- [ ] Medium-priority sections reviewed
- [ ] State-specific provisions verified (CA, NY minimum)
- [ ] Written sign-off from attorney obtained

### Implementation
- [ ] Terms display correctly on platform
- [ ] "Accept Terms" flow tested and functional
- [ ] Version control system in place for Terms updates
- [ ] Process for notifying users of material changes established

---

## Specific Questions for Legal Counsel

1. **Entity Structure:** Is the LLC/Global Inc. separation adequately disclosed to avoid piercing the corporate veil?

2. **CA Arbitration Opt-Out:** Does the 30-day opt-out procedure comply with current CA case law (e.g., *Sanchez v. Valencia Holding Co.*)?

3. **Chargeback Ban:** Is the immediate permanent ban + earnings forfeiture enforceable, or does it violate consumer protection laws in any state?

4. **Creator Classification:** Is the independent contractor classification defensible if creators earn significant income from the platform?

5. **Minor Appearance:** Does the family content exception adequately protect against child exploitation liability while allowing legitimate family vlogs?

6. **DMCA Safe Harbor:** Are all safe harbor requirements met, particularly the repeat infringer policy?

7. **State Refund Laws:** Are there other states besides CA and NY with specific refund requirements we must address?

8. **Limitation of Liability:** Is the 6-month payment cap enforceable in all states, particularly those with stronger consumer protection laws?

---

## Additional Resources Needed

**For Complete Review, Counsel May Request:**

1. **Platform Architecture Documentation:** To understand technical implementation of policies
2. **Content Moderation Procedures:** Internal documentation of how violations are detected/enforced
3. **CSAM Reporting Workflow:** Step-by-step process for mandatory NCMEC reporting
4. **Stripe Agreement:** Full Stripe Terms and fee structure
5. **Creator Payout Implementation Plan:** Technical details of Stripe Connect integration
6. **Prior TOS Versions:** To understand evolution and any user communications about changes

---

## Attorney Contact & Engagement

**When engaging counsel, provide:**
1. This document (TOS_LEGAL_REVIEW_NOTES.md)
2. Primary Terms of Service (TERMS_OF_SERVICE.md)
3. Platform architecture overview
4. Business model summary (alpha status, monetization timeline)
5. Specific concerns or questions from business stakeholders

**Estimated Review Time:** 14-22 hours for comprehensive review of all flagged sections.

---

**Document Prepared By:** AI Agent  
**Review Required By:** Licensed Delaware attorney with technology law expertise  
**Status:** Pre-deployment - NOT approved for production use

---

**PubSub LLC** (Delaware)  
8 The Grn, STE B, Dover, DE 19901, United States  
legal@pubsubllc.com
