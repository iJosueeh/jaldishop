export interface MerchantSector {
  id: string;
  name: string;
  challenge: string;
  solution: string;
}

export interface MerchantCapability {
  id: string;
  title: string;
  description: string;
}

export interface MerchantComparisonRow {
  criterion: string;
  traditionalChat: string;
  jaldishopStore: string;
}

export const MERCHANT_SECTORS: MerchantSector[] = [
  {
    id: 'pastelerias',
    name: 'Pastelerías y panaderías',
    challenge: 'Pedidos acumulados para el mismo horario y dudas por WhatsApp sobre disponibilidad.',
    solution: 'Muestra cuántos cupos quedan por turno y cierra automáticamente la franja cuando llegas al límite de horno.',
  },
  {
    id: 'restaurantes',
    name: 'Cocinas ocultas y menús diarios',
    challenge: 'Saturación en horas punta (12:00 a 2:00 p. m.) y comprobantes de pago sin verificar.',
    solution: 'Recibe órdenes pagadas con Mercado Pago, Yape o Plin antes de encender la cocina, organizadas por hora de despacho.',
  },
  {
    id: 'floristerias',
    name: 'Floristerías y regalos',
    challenge: 'Fechas clave con alta demanda donde confirmar dirección, dedicatoria y pago toma decenas de mensajes.',
    solution: 'Tu cliente elige producto, fecha, franja y deja su dirección en mapa en un solo flujo sin ida y vuelta.',
  },
  {
    id: 'talleres',
    name: 'Talleres artesanales y bajo pedido',
    challenge: 'Producción por lotes limitados sin visibilidad clara de entregas pendientes.',
    solution: 'Controla tu capacidad diaria y entrega comprobantes y estados claros desde un panel único.',
  },
];

export const MERCHANT_CAPABILITIES: MerchantCapability[] = [
  {
    id: 'url-propia',
    title: 'Catálogo público con enlace propio',
    description: 'Comparte tu tienda en Instagram, TikTok o WhatsApp con precios claros en S/, fotos y variantes.',
  },
  {
    id: 'control-cupos',
    title: 'Límite de pedidos por franja',
    description: 'Define cuántos pedidos aceptas por hora o turno para delivery y retiro en local.',
  },
  {
    id: 'cobros-verificados',
    title: 'Cobros verificados y efectivo opcional',
    description: 'Acepta tarjetas, Yape y Plin mediante pasarela o habilita pago en efectivo cuando te convenga.',
  },
  {
    id: 'cupones-tienda',
    title: 'Cupones propios de tu marca',
    description: 'Crea códigos promocionales con monto mínimo, descuento en S/ o porcentaje y vigencia controlada.',
  },
  {
    id: 'resumen-whatsapp',
    title: 'Resumen ordenado a WhatsApp',
    description: 'Cada pedido confirmado llega con código de orden, franja elegida, detalle de ítems y dirección.',
  },
  {
    id: 'panel-finanzas',
    title: 'Historial de pedidos y liquidaciones',
    description: 'Consulta ventas, estados de preparación y abonos hacia tu cuenta bancaria registrada.',
  },
];

export const MERCHANT_COMPARISON_ROWS: MerchantComparisonRow[] = [
  {
    criterion: 'Límite de pedidos por hora',
    traditionalChat: 'Manual: debes avisar por chat cuando ya no alcanzas',
    jaldishopStore: 'Automático: la franja se bloquea al llegar al tope',
  },
  {
    criterion: 'Validación de pagos',
    traditionalChat: 'Revisar capturas una por una en el banco',
    jaldishopStore: 'Confirmación automática antes de preparar',
  },
  {
    criterion: 'Datos de entrega y pedido',
    traditionalChat: 'Mensajes sueltos, audios y direcciones incompletas',
    jaldishopStore: 'Ficha única con productos, horario y ubicación en mapa',
  },
  {
    criterion: 'Promociones y cupones',
    traditionalChat: 'Descuentos calculados a mano en cada chat',
    jaldishopStore: 'Reglas automáticas de vigencia y pedido mínimo en S/',
  },
];
