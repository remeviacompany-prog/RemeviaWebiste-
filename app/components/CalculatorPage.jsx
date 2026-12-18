'use client';

import React from 'react';
import PageHero from './PageHero';
import ProgrammeBuilder from './ProgrammeBuilder';
import { useLanguage } from '../context/LanguageContext';

export default function CalculatorPage() {
  const { t } = useLanguage();
  return (
    <>
      <PageHero
        scene="science"
        crumb={t("Calculator")}
        title={t("Plan your antibiotic-free programme in under a minute")}
        lede={t("Enter your flock and pick your products. Get a day-by-day dosing calendar and the quantities to order, worked out from Remevia label rates.")}
      />
      <ProgrammeBuilder head={null} />
    </>
  );
}
