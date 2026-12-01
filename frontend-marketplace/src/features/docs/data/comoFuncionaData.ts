import { env } from '@/core/config/env';

export type AudienceTab = 'compradores' | 'comercios';
export type CalloutVariant = 'nota' | 'tip' | 'importante';
export type FaqCategoryId =
  | 'pedidos-franjas'
  | 'pagos-tarifas'
  | 'cupones'
  | 'comercios';

export interface GuideStep {
  title: string;
  detail: string;
}

export interface GuideCallout {
  variant: CalloutVariant;
  title: string;
  body: string;
}

export interface GuideExampleRow {
  scenario: string;
  subtotal: string;
  serviceFee: string;
  totalNote: string;
}

export interface GuideCta {
  label: string;
  href: string;
  external?: boolean;
}

export interface GuideSection {
  id: string;
  audience: AudienceTab;
  navLabel: string;
  title: string;
  summary: string;
  paragraphs: string[];
  steps?: GuideStep[];
  examples?: GuideExampleRow[];
  callouts?: GuideCallout[];
  cta?: GuideCta;
  keywords: string[];
}

export interface FaqItem {
  id: string;
  audience: AudienceTab;
  category: FaqCategoryId;
  categoryLabel: string;
  question: string;
  answer: string;
  keywords: string[];
}

export const AUDIENCE_TABS: { id: AudienceTab; label: string; description: string }[] = [
  {
    id: 'compradores',
    label: 'Para Compradores',
    description: 'Franjas reales, pagos, tarifa de servicio, cupones y seguimiento.',
  },
  {
    id: 'comercios',
    label: 'Para Comercios',
    description: 'Registro, cupos por turno, catálogo y liquidaciones.',
  },
];

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'franjas',
    audience: 'compradores',
    navLabel: 'Franjas horarias',
    title: 'Franjas horarias reales',
    summary:
      'Cada comercio define cuántos pedidos puede preparar por turno. Así el horario que eliges en pantalla está garantizado sin sobreventa.',
    paragraphs: [
      'A diferencia de una tienda tradicional donde todos compran para "lo antes posible", en JaldiShop cada negocio organiza su cocina o taller en bloques horarios (por ejemplo, 10:00 – 11:00 a. m. o 4:00 – 5:00 p. m.) con un número máximo de cupos.',
      'Cuando un turno alcanza su límite, se cierra automáticamente. Si ves una franja marcada como completa, significa que la tienda ya comprometió toda su capacidad para ese horario y deberás elegir el siguiente turno disponible.',
    ],
    steps: [
      {
        title: 'Elige tienda y productos',
        detail: 'Agrega tus productos al carrito desde el catálogo de la tienda.',
      },
      {
        title: 'Selecciona fecha y franja disponible',
        detail: 'Escoge entrega por delivery o retiro en tienda dentro de los turnos abiertos.',
      },
      {
        title: 'Reserva temporal de 10 minutos',
        detail:
          'Al pasar a pagar, JaldiShop bloquea tu cupo por 10 minutos para que nadie más tome ese horario mientras completas el pago.',
      },
    ],
    callouts: [
      {
        variant: 'importante',
        title: 'Ventana de pago de 10 minutos',
        body: 'Si el temporizador de 10 minutos vence antes de confirmar el pago, el cupo vuelve a quedar libre automáticamente para otros compradores.',
      },
      {
        variant: 'tip',
        title: 'Compra con anticipación en horas punta',
        body: 'Para almuerzos, fines de semana o fechas festivas, reserva tu franja temprano desde la página de la tienda.',
      },
    ],
    cta: {
      label: 'Explorar tiendas con cupos disponibles',
      href: '/tiendas',
    },
    keywords: [
      'franja',
      'horario',
      'cupo',
      'turno',
      'sobreventa',
      'reserva',
      '10 minutos',
      'puntualidad',
    ],
  },
  {
    id: 'pagos-tarifas',
    audience: 'compradores',
    navLabel: 'Pagos y tarifas',
    title: 'Pagos, tarifa de servicio y exoneración',
    summary:
      'Paga de forma digital o en efectivo según cada tienda. Conoce cuándo aplica la tarifa de servicio y cómo exonerarla.',
    paragraphs: [
      'En el checkout puedes pagar con billeteras digitales (Yape o Plin) y tarjetas de débito o crédito procesadas mediante Mercado Pago. Algunas tiendas también habilitan pago en efectivo contra entrega o retiro en local.',
      'La tarifa de servicio es un monto pequeño que cubre la operación tecnológica, la reserva de cupo en tiempo real y la validación segura de pagos. Cuando tu subtotal de productos alcanza o supera el monto mínimo de exoneración vigente, la tarifa pasa a S/ 0.00 automáticamente.',
    ],
    examples: [
      {
        scenario: 'Pedido debajo del mínimo de exoneración',
        subtotal: 'S/ 35.00',
        serviceFee: 'S/ 2.50',
        totalNote: 'Subtotal + tarifa de servicio (sin incluir envío si aplica)',
      },
      {
        scenario: 'Pedido que supera el monto mínimo de exoneración',
        subtotal: 'S/ 85.00',
        serviceFee: 'S/ 0.00 (Exonerada)',
        totalNote: 'Ahorras la tarifa de servicio automáticamente en el resumen',
      },
    ],
    callouts: [
      {
        variant: 'nota',
        title: 'Precios con IGV incluido',
        body: 'Todos los precios mostrados en catálogo y el desglose del checkout ya incluyen IGV cuando corresponde; nunca se suma un impuesto sorpresa al final.',
      },
    ],
    cta: {
      label: 'Ver productos del catálogo',
      href: '/productos',
    },
    keywords: [
      'pago',
      'yape',
      'plin',
      'mercado pago',
      'efectivo',
      'tarifa',
      'servicio',
      'exoneración',
      'exonerada',
      'monto mínimo',
      'igv',
    ],
  },
  {
    id: 'cupones',
    audience: 'compradores',
    navLabel: 'Cupones',
    title: 'Cupones y descuentos',
    summary:
      'Distingue entre cupones generales de JaldiShop y códigos promocionales propios de cada tienda antes de confirmar tu compra.',
    paragraphs: [
      'En el resumen del carrito o checkout puedes ingresar un código de cupón. Existen dos tipos: cupones de plataforma (emitidos por JaldiShop para campañas específicas) y cupones de tienda (creados por cada comercio para sus clientes).',
      'Cada cupón indica su porcentaje o monto fijo de descuento en S/, el pedido mínimo requerido, los rubros o tiendas participantes y su fecha de vigencia.',
    ],
    steps: [
      {
        title: 'Ingresa el código en el resumen',
        detail: 'Escribe el cupón exactamente como aparece (sin espacios extra) y presiona Aplicar.',
      },
      {
        title: 'Verifica las condiciones',
        detail:
          'Comprueba si requiere un subtotal mínimo en S/ o si aplica únicamente a una tienda o primera compra.',
      },
      {
        title: 'Confirma el descuento antes de pagar',
        detail: 'El monto descontado se refleja al instante en el total previo al pago.',
      },
    ],
    callouts: [
      {
        variant: 'nota',
        title: 'Un cupón por pedido',
        body: 'Los códigos promocionales no son acumulables entre sí dentro de una misma orden y tienen un límite de usos por usuario y fecha de expiración.',
      },
    ],
    cta: {
      label: 'Buscar tiendas con promociones',
      href: '/tiendas',
    },
    keywords: [
      'cupón',
      'cupones',
      'descuento',
      'código',
      'promoción',
      'vigencia',
      'plataforma',
      'tienda',
    ],
  },
  {
    id: 'entregas',
    audience: 'compradores',
    navLabel: 'Entregas y boletas',
    title: 'Seguimiento, entregas y comprobantes',
    summary:
      'Sigue el estado de tu pedido en tiempo real, coordina por WhatsApp, gestiona tus direcciones y solicita boleta o factura.',
    paragraphs: [
      'Una vez confirmado el pago, tu orden avanza por estados claros: Confirmado → En Preparación → En Camino (o Listo para Recojo) → Completado. Puedes revisar el avance en tu historial de pedidos.',
      'Si elegiste delivery, guarda tus direcciones frecuentes con referencia exacta y ubicación en mapa para acelerar futuras compras. Además, al confirmar tu pedido recibes un acceso directo a WhatsApp con el código de orden para coordinar detalles con el comercio.',
    ],
    steps: [
      {
        title: 'Revisa tus direcciones guardadas',
        detail:
          'Mantén actualizada tu dirección principal, distrito y referencia de entrega antes de hacer checkout.',
      },
      {
        title: 'Sigue el estado de tu orden',
        detail:
          'Consulta el progreso en tiempo real y recibe notificaciones de cambio de estado.',
      },
      {
        title: 'Comprobante de pago',
        detail:
          'El comercio emite boleta de venta o factura según los datos tributarios que registres en el checkout.',
      },
    ],
    callouts: [
      {
        variant: 'tip',
        title: 'Coordina sin perder tu código de pedido',
        body: 'Usa el botón de WhatsApp desde el detalle de tu orden para enviar tu código de seguimiento preformateado al comercio.',
      },
    ],
    cta: {
      label: 'Administrar mis direcciones',
      href: '/mi-jaldishop/direcciones',
    },
    keywords: [
      'seguimiento',
      'delivery',
      'recojo',
      'whatsapp',
      'direcciones',
      'boleta',
      'factura',
      'comprobante',
      'estados',
      'mis pedidos',
    ],
  },
  {
    id: 'registro-comercio',
    audience: 'comercios',
    navLabel: 'Registro',
    title: 'Registro y activación de tienda',
    summary:
      'Crea tu cuenta de comercio, completa los datos de tu negocio y publica tu tienda para recibir pedidos organizados.',
    paragraphs: [
      'El portal de comercios está pensado para pastelerías, restaurantes, floristerías, talleres artesanales y negocios locales que trabajan bajo pedido.',
      'Desde tu registro configuras el nombre comercial, distrito de cobertura, WhatsApp de coordinación y métodos de entrega (delivery y/o retiro en tienda).',
    ],
    steps: [
      {
        title: 'Crea tu cuenta en el Portal MYPE',
        detail: 'Registra tu correo, RUC o DNI y datos básicos de tu negocio.',
      },
      {
        title: 'Configura zonas y modalidades de entrega',
        detail: 'Define si atiendes por retiro en local, delivery propio o ambos.',
      },
      {
        title: 'Publica tu tienda',
        detail: 'Una vez activo tu catálogo y horarios, tu tienda aparece en el marketplace.',
      },
    ],
    cta: {
      label: 'Ir al registro de comercios',
      href: new URL('/register', env.merchantUrl).href,
      external: true,
    },
    keywords: ['registro', 'comercio', 'tienda', 'activar', 'mype', 'negocio'],
  },
  {
    id: 'capacidad-franjas',
    audience: 'comercios',
    navLabel: 'Capacidad y cupos',
    title: 'Capacidad por franjas horarias',
    summary:
      'Establece cuántos pedidos puede atender tu equipo por cada bloque horario y evita retrasos o sobreventa.',
    paragraphs: [
      'En tu panel de administración defines tus días de atención, la duración de cada turno y el límite máximo de pedidos por franja (por ejemplo, 5 pedidos entre 12:00 y 1:00 p. m.).',
      'Cuando los compradores reservan cupos, el sistema descuenta automáticamente la disponibilidad y cierra la franja al llegar a cero, protegiendo la puntualidad de tu cocina o taller.',
    ],
    callouts: [
      {
        variant: 'importante',
        title: 'Bloqueo preventivo durante el checkout',
        body: 'Mientras un cliente está pagando, su cupo queda reservado por 10 minutos para evitar que dos personas compren el último espacio del mismo turno.',
      },
    ],
    keywords: ['capacidad', 'cupos', 'franja', 'sobreventa', 'turnos', 'horarios'],
  },
  {
    id: 'catalogo-pedidos',
    audience: 'comercios',
    navLabel: 'Catálogo y pedidos',
    title: 'Gestión de catálogo y pedidos',
    summary:
      'Organiza productos, precios en S/, stock disponible, cupones propios de tienda y estados de preparación.',
    paragraphs: [
      'Mantén tu catálogo actualizado con fotos claras, tiempos de preparación y variantes. También puedes crear cupones exclusivos de tu tienda con monto mínimo y vigencia definida.',
      'Cada pedido confirmado llega ordenado con horario comprometido, productos, dirección o retiro y enlace directo al WhatsApp del comprador.',
    ],
    keywords: ['catálogo', 'productos', 'pedidos', 'cupones', 'stock', 'estados'],
  },
  {
    id: 'liquidaciones',
    audience: 'comercios',
    navLabel: 'Cobros y liquidaciones',
    title: 'Cobros, comisiones y liquidaciones',
    summary:
      'Recibe pagos verificados en línea y consulta el detalle transparente de tus ventas y liquidaciones.',
    paragraphs: [
      'Los pagos digitales con tarjeta, Yape o Plin a través de la pasarela quedan validados antes de pasar a preparación, reduciendo cancelaciones y comprobantes falsos.',
      'Desde la sección financiera de tu panel visualizas el desglose por pedido, descuentos aplicados por cupones y el cronograma de liquidación hacia tu cuenta bancaria registrada.',
    ],
    callouts: [
      {
        variant: 'nota',
        title: 'Historial descargable',
        body: 'Cada movimiento muestra el subtotal de productos, descuentos propios y el neto a liquidar en S/.',
      },
    ],
    keywords: ['liquidaciones', 'cobros', 'pagos', 'comisiones', 'finanzas', 'cuenta'],
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-reserva-10-min',
    audience: 'compradores',
    category: 'pedidos-franjas',
    categoryLabel: 'Pedidos y Franjas',
    question: '¿Qué pasa si se acaban los 10 minutos mientras estoy pagando?',
    answer:
      'Si el temporizador de 10 minutos vence antes de completar el pago, el cupo de la franja horaria se libera para otros compradores. Puedes regresar al carrito, elegir una franja disponible e intentar el pago nuevamente sin que se te haya cobrado.',
    keywords: ['10 minutos', 'tiempo', 'reserva', 'franja', 'expira'],
  },
  {
    id: 'faq-horario-lleno',
    audience: 'compradores',
    category: 'pedidos-franjas',
    categoryLabel: 'Pedidos y Franjas',
    question: '¿Por qué un horario aparece completo o no seleccionable?',
    answer:
      'Cada tienda fija un límite real de pedidos por turno según su capacidad de preparación. Cuando todos los cupos de esa franja se ocupan, el horario se bloquea automáticamente para garantizar entregas puntuales.',
    keywords: ['completo', 'lleno', 'bloqueado', 'cupo', 'franja'],
  },
  {
    id: 'faq-tarifa-exoneracion',
    audience: 'compradores',
    category: 'pagos-tarifas',
    categoryLabel: 'Pagos y Tarifas',
    question: '¿Cómo funciona la exoneración de la tarifa de servicio?',
    answer:
      'Cuando el subtotal de tus productos supera el monto mínimo vigente de exoneración, la tarifa de servicio se reduce automáticamente a S/ 0.00 en el resumen del carrito y del checkout.',
    keywords: ['tarifa', 'servicio', 'exoneración', 'gratis', 'monto mínimo'],
  },
  {
    id: 'faq-metodos-pago',
    audience: 'compradores',
    category: 'pagos-tarifas',
    categoryLabel: 'Pagos y Tarifas',
    question: '¿Qué métodos de pago acepta JaldiShop?',
    answer:
      'Puedes pagar con Yape, Plin y tarjetas de débito o crédito mediante Mercado Pago. Adicionalmente, algunos comercios habilitan pago en efectivo contra entrega o retiro en tienda.',
    keywords: ['yape', 'plin', 'tarjeta', 'efectivo', 'mercado pago'],
  },
  {
    id: 'faq-cupon-no-aplica',
    audience: 'compradores',
    category: 'cupones',
    categoryLabel: 'Cupones',
    question: '¿Por qué mi cupón dice que no es válido o no aplica?',
    answer:
      'Verifica que el cupón esté vigente, que pertenezca a la tienda correcta (si es cupón de tienda) y que tu subtotal de productos alcance el monto mínimo requerido en S/. Tampoco es posible combinar dos cupones en el mismo pedido.',
    keywords: ['cupón', 'inválido', 'mínimo', 'vigencia', 'descuento'],
  },
  {
    id: 'faq-diferencia-cupones',
    audience: 'compradores',
    category: 'cupones',
    categoryLabel: 'Cupones',
    question: '¿Cuál es la diferencia entre un cupón de plataforma y uno de tienda?',
    answer:
      'Los cupones de plataforma son campañas generales de JaldiShop válidas en comercios participantes, mientras que los cupones de tienda son creados directamente por un negocio específico y aplican solo a su catálogo.',
    keywords: ['plataforma', 'tienda', 'cupón', 'diferencia'],
  },
  {
    id: 'faq-comercio-cupos',
    audience: 'comercios',
    category: 'comercios',
    categoryLabel: 'Comercios',
    question: '¿Puedo cambiar la cantidad de cupos por franja después de abrir mi tienda?',
    answer:
      'Sí. Desde tu panel de comercio puedes ajustar los cupos de futuras franjas en cualquier momento según la demanda de tu equipo o días festivos, sin afectar pedidos ya confirmados.',
    keywords: ['cupos', 'cambiar', 'franjas', 'panel', 'comercio'],
  },
  {
    id: 'faq-comercio-liquidacion',
    audience: 'comercios',
    category: 'comercios',
    categoryLabel: 'Comercios',
    question: '¿Cómo y cuándo recibo el dinero de mis ventas digitales?',
    answer:
      'Las ventas confirmadas se acumulan en tu balance de comercio y se liquidan hacia tu cuenta bancaria registrada según el calendario de abonos visible en tu panel financiero.',
    keywords: ['dinero', 'liquidación', 'banco', 'ventas', 'comercio'],
  },
];
