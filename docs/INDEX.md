# Nivedge Documentation Index

Start with the [current working checkpoint](00-project/CURRENT_WORKING_CHECKPOINT.md) and [project status](../PROJECT_STATUS.md). They describe the current verified implementation and deployment state; dated audit and acceptance records below retain their historical scope.

## 00 — Project control
Project Control Ledger, Current-State Audit, Gap Analysis, Risk Register, Assumption Register, Decision Log, Requirements Traceability Matrix, Execution Roadmap, Master Prompt Audit, Issue Register, 50-Document Completeness Matrix, Gate 0 and Gate 1 acceptance records.

## 01 — Product
Product definition, Vision, PRD, Personas/JTBD, Feature Architecture, Analytics/Scoring, Business/Pricing, GTM/Roadmap, Project Charter, User Journey Map, Feature Inventory, MVP/Post-MVP Scope and research evidence.

## 02 — Design
Figma-ready plan, Information Architecture, Design System Direction, Navigation/Page/Screen Inventory. Additional Gate-2 token/component/flow/state specifications are maintained here.

## 03 — Requirements
Requirements Backlog, Product Requirements, User Stories/Acceptance, Non-Functional Requirements, Data Classification, Accessibility, Performance, SEO, Product Analytics, Error/Logging and Browser/Device Support.

## 04 — Architecture
Architecture Baseline, System Architecture, Broker Integration, Data Model, Auth/Authorization, Supabase Schema/RLS Plan, API Contracts, Core Schema Review, Environment Strategy and ADRs.

## 05 — Security / privacy / compliance
Security Plan, Source Audit, India Regulatory Research, Threat Model, Privacy/Data Retention, Cookie/Tracking Inventory and Legal Page Requirements.

## 06 — Email
Email Infrastructure Plan and Email Event Model.

## 07 — Operations
Backup/Recovery, Incident Response, Rollback, Release Checklist, Production Acceptance Checklist, Operations Runbook, Developer Setup, Environment Variable Reference, Dependency Inventory, Third-Party Service Inventory and Final Handover Skeleton.

## 08 — PDF planning
Validated-source PDF dossier plan. Cosmetic/final PDFs are not generated before source acceptance.

## 09 — Testing
Foundation audits, production runtime smoke baseline and Product Test Strategy.

## 10 — Deployment
Deployment baseline, GitHub/Vercel evidence, Connected Platform Re-Audit, Vercel-native DNS plan and CI/CD plan.

## Current gates
- Gate 0: PASS.
- Gate 1: CONDITIONAL PASS.
- Gate 2: PASS.
- Gate 3: CONDITIONAL PASS.
- Gate 4: IN PROGRESS.
- Cloudflare preview/development deployment and health verification: verified for the exact commit recorded in the current working checkpoint.
- Production launch/acceptance remains incomplete; backend isolation, broker/market-data approval, legal sign-off and protected-main availability remain tracked blockers.

Use `docs/00-project/10_DOCUMENTATION_COMPLETENESS_MATRIX.md` to map the master constitution's 50 required documentation items to source files.
