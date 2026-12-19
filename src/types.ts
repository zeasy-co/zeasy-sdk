export type Money = string;

export interface BusinessHourRange {
  days: number[];
  open_time: string;
  close_time: string;
  is_closed: boolean;
}

export interface BusinessAddress {
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  postal_code: string;
  latitude: number | null;
  longitude: number | null;
}

export interface ContextBusiness {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  email: string | null;
  website: string | null;
  wa_id: string | null;
  document: string | null;
  timezone: string;
  currency: string;
  hours: BusinessHourRange[];
  address: BusinessAddress | null;
}

export interface Brand {
  logo: string | null;
  favicon: string | null;
  primary_color: string;
  secondary_color: string;
  font_family: 'system' | 'serif' | 'rounded' | 'mono';
  instagram_url: string;
  facebook_url: string;
  tiktok_url: string;
  whatsapp_number: string;
  footer_text: string;
}

export type MarketingProvider = 'ga4' | 'meta_pixel' | 'tiktok_pixel' | 'google_ads';

/** Ferramenta de marketing ligada pelo lojista; só o ID público, nunca segredo. */
export interface MarketingTrackerInfo {
  provider: MarketingProvider;
  id: string;
}

export interface ChannelContext {
  business: ContextBusiness;
  brand: Brand;
  marketing?: { trackers: MarketingTrackerInfo[] };
  channel: {
    kind: string;
    status: 'active' | 'paused';
    is_under_maintenance: boolean;
    maintenance_message: string;
    customer_access: 'open' | 'existing_only';
    settings: Record<string, unknown>;
    settings_version: number;
    config: Record<string, unknown>;
  };
}

export type InputMode = 'single' | 'multiple' | 'quantity';

export interface ProductImage {
  id: string;
  image_url: string | null;
  order: number;
  is_primary: boolean;
  alt_text: string | null;
}

export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
}

export interface VariantAxis {
  id: string;
  name: string;
  selection: {
    mode: InputMode;
    min_distinct: number;
    max_distinct: number | null;
    min_units: number;
    max_units: number | null;
    max_units_per_value: number | null;
    scope: 'configuration' | 'order';
  };
  values: { id: string; name: string; image: string | null; is_default: boolean }[];
}

export interface BundleChoice {
  id: string;
  component_sku_id: string;
  name: string;
  quantity_per_bundle_unit: number;
  price: Money | null;
  available: boolean;
}

export interface BundleSlot {
  id: string;
  name: string;
  position?: number;
  min_choices: number;
  max_choices: number;
  is_required: boolean;
  choices: BundleChoice[];
}

export interface Sku {
  id: string;
  code: string;
  values: string[];
  variant_values: Record<string, string>;
  price: Money | null;
  compare_at_price: Money | null;
  price_tiers: { min_quantity: number; unit_price: Money }[];
  price_unavailable: boolean;
  available: boolean;
  available_quantity: number | null;
  image: string | null;
  bundle: { inventory_policy: string; slots: BundleSlot[] } | null;
}

export interface CustomizationChoice {
  id: string;
  name: string;
  description: string;
  price: Money | null;
}

export interface CustomizationGroup {
  id: string;
  name: string;
  position?: number;
  input_mode: InputMode;
  min_choices: number;
  max_choices: number | null;
  min_units: number;
  max_units: number | null;
  max_units_per_choice: number | null;
  is_required: boolean;
  choices: CustomizationChoice[];
}

export interface SalesPolicy {
  id: string;
  target: 'product' | 'sku';
  min_total: number | null;
  max_total: number | null;
  increment: number | null;
  case_pack: number | null;
  allow_sku_mix: boolean;
}

export interface CatalogItem {
  id: string;
  name: string;
  description: string | null;
  slug: string;
  brand: string | null;
  category: CatalogCategory | null;
  is_highlight: boolean;
  is_best_seller?: boolean;
  availability: string;
  catalog_configuration_version: number;
  image: string | null;
  images: ProductImage[];
  available: boolean;
  price: Money | null;
  compare_at_price: Money | null;
  is_from_price: boolean;
  axes: VariantAxis[];
  skus: Sku[];
  customization_groups: CustomizationGroup[];
  sales_policy: SalesPolicy | null;
}

export interface CatalogPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: CatalogItem[];
}

export interface LineInput {
  sku_id: string;
  quantity: number;
  customizations: { choice_id: string; units: number }[];
  components: { slot_id: string; bundle_choice_id: string; quantity: number }[];
  observation?: string;
}

export interface BatchQuote {
  product_id: string;
  observed_catalog_configuration_version: number;
  lines: { sku_id: string; quantity: number; unit_price: Money; line_total: Money; price_breakdown: Record<string, unknown>[] }[];
  batch_total: Money;
  price_version: string;
  request_id: string;
  availability_scope?: string;
  observed_line_version?: number;
}

export interface AuthConfig {
  login_identity_kind: 'email' | 'phone';
  customer_access: 'open' | 'existing_only';
  signup_allowed: boolean;
}

export interface OrderSummary {
  id: string;
  order_id: string;
  created_at: string;
  fulfillment_status: FulfillmentStatus;
  payment_status: PaymentStatus;
  is_enabled: boolean;
  total: Money;
  items_count: number;
}

export interface ProfileAddress {
  id: number;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  postal_code: string;
  is_default: boolean;
}

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  phone_number: string;
  document: string | null;
  addresses: ProfileAddress[];
  recent_orders: OrderSummary[];
  stats: { orders_this_month: number; spent_this_month: Money };
  saved_cards: SavedCard[];
}

export type AddressType = 'home' | 'work' | 'delivery' | 'billing' | 'other';

export interface AddressBookEntry extends ProfileAddress {
  address_type: AddressType;
  created_at: string;
}

export interface CustomerAddress {
  id: number;
  created_at: string;
  updated_at: string;
  postal_code: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  address_type: AddressType;
  is_default: boolean;
  order_only: boolean;
  customer: string;
}

export interface AddressInput {
  address_type?: AddressType;
  postal_code: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  is_default?: boolean;
}

export type FulfillmentStatus = 'awaiting_acceptance' | 'accepted' | 'preparing' | 'in_transit' | 'delivered' | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type OrderType = 'delivery' | 'pickup';

export interface OrderPaymentMethod {
  id: string;
  payment_type: 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BANK_SLIP' | 'CASH';
  payment_type_display: string;
  display_name: string;
  method_type: 'online' | 'offline';
  method_type_display: string;
  in_checkout: boolean;
  on_delivery: boolean;
  fee_type: 'PERCENT' | 'AMOUNT';
  fee_value: Money | null;
  fee_display: string;
  max_installments: number;
  charged_online: boolean;
  is_active: boolean;
}

export interface OrderLine {
  id: string;
  configuration_id: string;
  sku_id: string;
  product_id: string;
  quantity: number;
  version: number;
  status: 'active' | 'cancelled';
  observation: string;
  product_name: string;
  sku_code: string;
  variant_values: { axis: string; value: string }[];
  image: string | null;
  sku_unit_price: Money;
  unit_price: Money;
  compare_at_price: Money | null;
  line_total: Money;
  price_breakdown: Record<string, unknown>[];
  customizations: { choice_id: string | null; group_name: string; choice_name: string; units: number; unit_price: Money }[];
  components: { slot_id: string | null; bundle_choice_id: string | null; slot_name: string; product_name: string; sku_code: string; quantity: number; unit_price: Money }[];
}

export interface DeliveryOption {
  id: string;
  rule_id?: string;
  type: string;
  type_display: string;
  fee: number;
  estimated_time: string;
  description: string;
  distance_km: number | null;
  free_shipping_min_amount: number | null;
}

export interface PickupLocation {
  id: string;
  name: string;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  postal_code: string;
}

export interface DiscountInfo {
  type: 'coupon' | 'sale' | 'manual';
  discount_percentage: Money;
  discount_amount: Money;
  coupon_discount: Money;
  sale_discount: Money;
  applied_at: string | null;
  coupon_code?: string;
  points_used?: number;
  coupon_details?: { required_points: number; expiration_date: string | null };
  description?: string;
}

export interface OrderDetail {
  id: string;
  order_id: string;
  fulfillment_status: FulfillmentStatus;
  payment_status: PaymentStatus;
  is_enabled: boolean;
  order_type: OrderType;
  created_at: string;
  updated_at: string;
  subtotal: Money;
  delivery_fee: Money;
  amount_value: Money;
  payment: OrderPaymentMethod | null;
  pay_on_delivery: boolean;
  payment_fee: Money;
  notes: string | null;
  discount: Money;
  discount_info: DiscountInfo | null;
  customer: { id: string; name: string; email: string | null; wa_id: string | null; document: string | null; addresses: CustomerAddress[] };
  lines: OrderLine[];
  delivery: { id: string; type: OrderType; fee: Money; rule_id: string | null; option_id: string | null; estimated_time: string | null };
  delivery_address: CustomerAddress | null;
  payment_methods: OrderPaymentMethod[];
  business: {
    payment_disclosures?: Partial<Record<PaymentDisclosureMethod, PaymentDisclosure | null>>;
    id: string;
    name: string;
    description: string | null;
    slug: string;
    business_type: string;
    business_category: string;
    document: string | null;
    document_type: string | null;
    wa_id: string | null;
    email: string | null;
    website: string | null;
    timezone: string;
    currency: string;
    has_payment_provider: boolean;
    online_payment_minimum: Money | null;
    brand: Brand;
    pickup_locations: PickupLocation[];
  };
  delivery_options: DeliveryOption[];
}

export interface LineBatch {
  configuration_id?: string;
  lines: LineInput[];
  expected_catalog_configuration_version?: number;
}

export type LineDraft = Omit<LineInput, 'sku_id'>;

export interface OrderWarning {
  code: string;
  message: string;
}

export interface OrderMutation {
  success: true;
  data: OrderDetail;
  warnings: OrderWarning[];
  order_line_ids?: string[];
  order_line_id?: string;
  configuration_id?: string;
  price_version?: string;
}

export interface AvailableCoupon {
  id: string;
  code: string;
  discount_type: 'percentage' | 'fixed_amount';
  discount_value: Money;
  discount_display: string;
  estimated_discount: Money;
  expiration_date: string;
  required_points: number;
  allowed_payment_methods: string[];
  eligible: boolean;
  blocked_reason: string | null;
  min_order_value: Money | null;
  scope_products: unknown;
  blocked_kind: string | null;
  missing_amount: Money;
}

export type CustomerOperation = 'confirm_order' | 'confirm_pay_on_delivery' | 'start_online_payment';

export type CustomerField = 'phone' | 'email' | 'document';

export interface PaymentDisclosure {
  provider: string;
  name: string;
  legal_name: string;
  statement: string;
  seal_url: string | null;
  support: { phone: string | null; email: string | null; note: string | null };
}

export type PaymentDisclosureMethod = 'pix' | 'card' | 'boleto';

export interface PixCharge {
  success: true;
  transaction_id: string;
  status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'canceled' | 'refunded';
  qr_code_data: string | null;
  qr_code_image_url: string | null;
  amount: Money;
  expires_at: string | null;
  request_id: string;
  disclosure?: PaymentDisclosure | null;
}

export interface CardHolderAddress {
  postal_code: string;
  address_number: string;
}

export interface SavedCard {
  id: string;
  brand: string;
  last_four: string;
  expiration_date: string;
  is_default: boolean;
}

export interface NewCardData {
  holder_name: string;
  number: string;
  expiration: string;
  cvv: string;
  brand: string;
  holder?: CardHolderAddress;
}

/** Cartão digitado agora ou um dos salvos (`card_id`), nunca os dois. */

export type CardChargeInput = { installments: number; card: NewCardData; card_id?: undefined } | { installments: number; card_id: string; card?: undefined };

export interface CardCharge {
  success: boolean;
  status: PixCharge['status'];
  transaction_id: string;
  message: string | null;
  request_id: string;
}

export interface PaymentStatusBody {
  success: true;
  fulfillment_status: FulfillmentStatus;
  payment_status: PaymentStatus;
  is_enabled: boolean;
  is_editable: boolean;
  edit_block_reason: string | null;
  transaction: { id: string; status: PixCharge['status']; method_type: 'pix' | 'credit_card'; paid_at: string | null } | null;
}

export type FeedbackScore = 'poor' | 'ok' | 'great';

export type FeedbackReason = 'fast_and_practical' | 'solved_my_doubts' | 'attentive_service' | 'easy_to_buy' | 'personalized_offers';

export interface DeliveryOptions {
  options: DeliveryOption[];
  distance_km: number | null;
}

export interface OrderAddressResult {
  address: CustomerAddress;
  auto_selected: boolean;
  order: OrderDetail | null;
}

export interface CustomerFieldsResult {
  name: string;
  email: string | null;
  document: string | null;
  phone: string | null;
}

export type ProblemCategory = 'order' | 'payment' | 'catalog' | 'delivery' | 'other';
