'use client';

import React from 'react';
import { useLanguage } from '../context/LanguageContext';

export const WHATSAPP = '917994764845'; // Remevia's number, unless another is set in the admin

// Shown after an enquiry is sent: opens WhatsApp with the visitor's details already written,
// so the conversation starts there straight away.
export function whatsappLink({ name, company, about, number = WHATSAPP }) {
  const who = [name?.trim(), company?.trim()].filter(Boolean).join(', ');
  const text = `Hello Remevia,${who ? ` this is ${who}.` : ''} I have just sent an enquiry on remevia.in${about ? `: ${about}` : ''}. Please reply to me here.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export default function WhatsAppContinue({ name, company, about }) {
  const { t, link } = useLanguage();
  return (
    <a className="btn btn--wa" href={whatsappLink({ name, company, about, number: link('whatsapp', WHATSAPP) })} target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.98L2 22l5.16-1.5A9.93 9.93 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.06.89.9-2.98-.2-.31A8.22 8.22 0 1 1 12.04 20.1Zm4.5-6.15c-.25-.12-1.46-.72-1.69-.8-.22-.08-.39-.12-.55.12-.16.25-.63.8-.78.97-.14.16-.29.18-.53.06-.25-.12-1.04-.38-1.98-1.22a7.4 7.4 0 0 1-1.37-1.7c-.14-.25-.02-.38.1-.5.12-.12.25-.3.38-.44.12-.15.16-.25.25-.42.08-.16.04-.3-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.65.3-.23.25-.86.85-.86 2.06 0 1.22.88 2.4 1 2.56.13.16 1.74 2.65 4.21 3.72.59.25 1.05.4 1.4.52.6.19 1.13.16 1.56.1.47-.07 1.46-.6 1.66-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.47-.28Z" /></svg>
      {t('Continue on WhatsApp')}
    </a>
  );
}
