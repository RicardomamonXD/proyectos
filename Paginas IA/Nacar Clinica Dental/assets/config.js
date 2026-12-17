/* =========================================================
   CONFIGURACIÓN DE LA CLÍNICA — edita solo este archivo
   Todo el sitio (precios, horarios, WhatsApp, textos de
   tratamientos, preguntas frecuentes) se lee de aquí.
   Los valores de abajo son de MUESTRA: reemplázalos.
   ========================================================= */
window.CLINIC = {
  name: "Clínica Dental Nácar",
  city: "Cali",
  country: "Colombia",
  address: "Calle 00 # 00-00, Consultorio 000, Cali",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Clinica+Dental+Cali",
  phone: "+57 602 000 0000",          // fijo o celular, tal como se marca
  whatsapp: "573000000000",            // solo números, con indicativo (57...)
  email: "citas@tudominio.com",
  reps: "Código REPS: 0000000000",      // habilitación en el Registro de Prestadores de Salud
  instagram: "https://instagram.com/",
  airportMinutes: 35,                   // minutos desde el aeropuerto (pacientes internacionales)

  // Horario por día (0 = domingo … 6 = sábado). Formato 24 h.
  hours: {
    0: [],
    1: [["08:00", "18:00"]],
    2: [["08:00", "18:00"]],
    3: [["08:00", "18:00"]],
    4: [["08:00", "18:00"]],
    5: [["08:00", "18:00"]],
    6: [["08:00", "13:00"]]
  },
  timezone: "America/Bogota",
  emergencyText: "Urgencias por dolor: escríbenos por WhatsApp y te damos prioridad el mismo día.",

  // Financiación (simulación referencial; ajústala a tu convenio real)
  financing: {
    monthlyRate: 0.019,                 // 1,9 % mes vencido. Usa 0 para "sin intereses"
    months: [3, 6, 12, 18, 24, 36],
    defaultMonths: 12,
    partner: "Con aliados financieros o pago directo con la clínica"
  },

  usdRate: 4000,                        // COP por USD (tasa referencial, actualízala)

  // Tratamientos: precio mínimo y máximo en COP
  treatments: [
    { id: "limpieza", icon: "spark", name: "Limpieza y profilaxis", name_en: "Cleaning & prophylaxis",
      desc: "Retiro de placa y sarro, pulido y revisión completa.", desc_en: "Plaque and tartar removal, polishing and full check-up.",
      min: 120000, max: 220000, sessions: "1 sesión" },
    { id: "blanqueamiento", icon: "sun", name: "Blanqueamiento", name_en: "Whitening",
      desc: "Aclara varios tonos en consultorio, con protección de encías.", desc_en: "Several shades lighter in-office, with gum protection.",
      min: 450000, max: 1200000, sessions: "1–2 sesiones" },
    { id: "resina", icon: "smile", name: "Diseño de sonrisa en resina", name_en: "Resin smile design",
      desc: "Corrige forma, color y tamaño en pocas citas.", desc_en: "Fixes shape, color and size in a few visits.",
      min: 2800000, max: 6500000, sessions: "2–3 sesiones" },
    { id: "carillas", icon: "gem", name: "Carillas de porcelana", name_en: "Porcelain veneers",
      desc: "Resultado natural y duradero, resistente a manchas.", desc_en: "Natural, long-lasting, stain-resistant result.",
      min: 9000000, max: 18000000, sessions: "3–4 sesiones" },
    { id: "ortodoncia", icon: "brace", name: "Ortodoncia con brackets", name_en: "Braces",
      desc: "Alinea dientes y mordida con seguimiento mensual.", desc_en: "Aligns teeth and bite with monthly follow-up.",
      min: 2500000, max: 5500000, sessions: "12–24 meses" },
    { id: "alineadores", icon: "clear", name: "Alineadores invisibles", name_en: "Clear aligners",
      desc: "Casi imperceptibles y removibles para comer.", desc_en: "Nearly invisible and removable to eat.",
      min: 6500000, max: 14000000, sessions: "6–18 meses" },
    { id: "implante", icon: "screw", name: "Implante dental", name_en: "Dental implant",
      desc: "Reemplaza un diente perdido con raíz de titanio y corona.", desc_en: "Replaces a missing tooth with a titanium root and crown.",
      min: 3200000, max: 5800000, sessions: "3–6 meses" },
    { id: "endodoncia", icon: "drop", name: "Endodoncia", name_en: "Root canal",
      desc: "Elimina el dolor y conserva tu diente natural.", desc_en: "Relieves pain and saves your natural tooth.",
      min: 450000, max: 950000, sessions: "1–2 sesiones" }
  ],

  // Equipo (reemplaza por tus profesionales reales, con su tarjeta profesional)
  team: [
    { initials: "NA", name: "Nombre Apellido", role: "Odontología estética y rehabilitación", card: "T.P. 000000" },
    { initials: "NA", name: "Nombre Apellido", role: "Especialista en ortodoncia", card: "T.P. 000000" },
    { initials: "NA", name: "Nombre Apellido", role: "Especialista en implantes", card: "T.P. 000000" }
  ],

  faqs: [
    { q: "¿La valoración tiene costo?", a: "La valoración virtual por WhatsApp es gratuita. La valoración presencial con radiografías tiene el valor que indique la clínica, y se descuenta si inicias tratamiento." },
    { q: "¿Puedo pagar en cuotas?", a: "Sí. Puedes financiar tu tratamiento con aliados financieros o directamente con la clínica. El simulador de esta página te da una cuota de referencia." },
    { q: "¿Cuánto dura un diseño de sonrisa?", a: "Depende del material. En resina suele hacerse en 2 o 3 citas; en porcelana, en 3 o 4 citas a lo largo de una a dos semanas." },
    { q: "¿Atienden pacientes del exterior?", a: "Sí. Te enviamos el plan y el precio antes de viajar, organizamos las citas en días seguidos y hacemos el seguimiento por WhatsApp cuando regresas." },
    { q: "¿El blanqueamiento daña el esmalte?", a: "Realizado por un profesional y con los productos adecuados, no daña el esmalte. Puede haber sensibilidad temporal que se controla." },
    { q: "¿Qué pasa con mis datos?", a: "Tus datos solo se usan para atender tu solicitud, según la Ley 1581 de 2012 y nuestra política de tratamiento de datos." }
  ]
};
