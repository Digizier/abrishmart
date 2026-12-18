"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, Truck, ArrowLeft, CheckCircle2, AlertCircle, Home, Building2, Tag, X } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { createOrder, validateCoupon, getSiteSettings, getStoredSettings } from "@/lib/db";
import { SiteSettings } from "@/lib/types";
import { compressAndUploadImage } from "@/lib/image-compress";

const CITIES = [
  "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta", "Sialkot", "Gujranwala", "Hyderabad", "Bahawalpur", "Sargodha", "Abbottabad", "Other"
];

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, clearCart } = useCart();

  const [addressType, setAddressType] = useState<"home" | "office">("home");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Lahore");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<"cod" | "jazzcash" | "easypaisa" | "bank" | "raast">("cod");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Promo Coupon States
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [isFreeShippingCoupon, setIsFreeShippingCoupon] = useState(false);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponMessage, setCouponMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(getStoredSettings());

  useEffect(() => {
    getSiteSettings().then((s) => {
      setSiteSettings(s);
      if (s.cod_enabled === false) setPaymentMethod("easypaisa");
    });

    const handleSettingsUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<SiteSettings>;
      if (customEvent.detail) {
        setSiteSettings(customEvent.detail);
        if (customEvent.detail.cod_enabled === false) {
          setPaymentMethod((prev) => (prev === "cod" ? "easypaisa" : prev));
        }
      } else {
        getSiteSettings(true).then((s) => {
          setSiteSettings(s);
          if (s.cod_enabled === false) {
            setPaymentMethod((prev) => (prev === "cod" ? "easypaisa" : prev));
          }
        });
      }
    };

    window.addEventListener("kb_settings_updated", handleSettingsUpdate);
    return () => window.removeEventListener("kb_settings_updated", handleSettingsUpdate);
  }, []);

  const codEnabled = siteSettings?.cod_enabled !== false;

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const freeShippingThreshold = siteSettings?.free_shipping_threshold ?? 2500;
  const baseDelivery = siteSettings?.delivery_charge ?? 200;
  const deliveryCharges = isFreeShippingCoupon || subtotal >= freeShippingThreshold || cart.length === 0 ? 0 : baseDelivery;
  const grandTotal = Math.max(0, subtotal + deliveryCharges - discountAmount);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = couponCode.trim().toUpperCase();
    if (!clean) return;
    setCouponLoading(true);
    setCouponMessage(null);
    const res = await validateCoupon(clean, subtotal);
    setCouponLoading(false);
    if (res.valid) {
      setAppliedCoupon(res.coupon?.code || clean);
      setDiscountAmount(res.discountAmount);
      setIsFreeShippingCoupon(res.freeShipping);
      setCouponMessage({ text: res.message, isError: false });
    } else {
      setCouponMessage({ text: res.message, isError: true });
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setDiscountAmount(0);
    setIsFreeShippingCoupon(false);
    setCouponCode("");
    setCouponMessage(null);
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-800">Your Cart is Empty</h2>
        <p className="text-xs text-slate-500">Please add products to your cart before proceeding to checkout.</p>
        <Link href="/shop" className="inline-block bg-brand-pink text-white text-xs font-bold py-2.5 px-6 rounded-full shadow">
          Explore Products
        </Link>
      </div>
    );
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!fullName.trim() || !phone.trim() || !address.trim()) {
      setErrorMessage("Please complete all required fields (Name, Phone, Address).");
      return;
    }

    setIsSubmitting(true);

    let paymentProofUrl = null;
    if (paymentMethod !== "cod" && proofFile) {
      setUploadingProof(true);
      const uploadRes = await compressAndUploadImage(proofFile, "abrishmart-media");
      paymentProofUrl = uploadRes.url;
      setUploadingProof(false);
    }

    const orderRes = await createOrder({
      order_number: "",
      customer_name: fullName.trim(),
      phone: phone.trim(),
      city,
      address: `[${addressType.toUpperCase()}] ${address.trim()}`,
      items: cart,
      subtotal,
      delivery_charges: deliveryCharges,
      discount: discountAmount,
      discount_code: appliedCoupon || undefined,
      total_amount: grandTotal,
      payment_method: paymentMethod,
      payment_status: paymentMethod === "cod" ? "pending" : "pending",
      payment_proof_url: paymentProofUrl,
      status: "Pending",
      order_notes: notes.trim(),
    });

    setIsSubmitting(false);

    if (orderRes.success && orderRes.order_number) {
      clearCart();
      if (typeof window !== "undefined") {
        sessionStorage.setItem("abm_last_order_id", orderRes.order_number);
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
      router.push(`/order-confirmation/?orderId=${orderRes.order_number}`);
    } else {
      setErrorMessage(orderRes.error || "Failed to submit order. Please try again.");
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <Link href="/shop" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-brand-pink mb-6">
        <ArrowLeft className="w-4 h-4" />
        <span>Continue Shopping</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Customer Information & Delivery Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
          <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">Delivery Information</h2>
              <p className="text-xs text-slate-500">
                {codEnabled
                  ? "Provide your shipping address for Cash on Delivery parcel dispatch."
                  : "Provide your shipping address and select EasyPaisa or Raast transfer."}
              </p>
          </div>

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handlePlaceOrder} className="space-y-4">
            {/* Address Type Selector Cards */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAddressType("home")}
                className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-bold transition ${
                  addressType === "home"
                    ? "border-brand-pink bg-brand-softPink text-brand-pink"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Home className="w-4 h-4" />
                <span>Home Delivery</span>
              </button>

              <button
                type="button"
                onClick={() => setAddressType("office")}
                className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-bold transition ${
                  addressType === "office"
                    ? "border-brand-pink bg-brand-softPink text-brand-pink"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Office / Commercial</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Usman Shah"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-pink/20 focus:border-brand-pink"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile / WhatsApp Number *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03451234567"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-pink/20 focus:border-brand-pink"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Destination City *</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-pink/20 focus:border-brand-pink"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Complete Street Address *</label>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House #, Street #, Mohalla / Sector, Famous Landmark"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-pink/20 focus:border-brand-pink resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Order Notes (Optional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Special delivery instructions"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-700"
              />
            </div>

            {/* Payment Method Accordion */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">Select Payment Method</h3>
              {!codEnabled && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                  Cash on Delivery (COD) is currently disabled. Please pay via EasyPaisa or Raast transfer.
                </div>
              )}
              <div className="space-y-2">
                {codEnabled && (
                  <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition ${
                    paymentMethod === "cod" ? "border-brand-pink bg-brand-softPink" : "border-slate-200 hover:bg-slate-50"
                  }`}>
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === "cod"}
                      onChange={() => setPaymentMethod("cod")}
                      className="text-brand-pink focus:ring-brand-pink"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-900">Cash on Delivery (COD)</p>
                      <p className="text-[11px] text-slate-500">Pay cash directly to courier at your doorstep.</p>
                    </div>
                  </label>
                )}

                <label className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                  paymentMethod === "easypaisa" ? "border-brand-pink bg-brand-softPink" : "border-slate-200 hover:bg-slate-50"
                }`}>
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === "easypaisa"}
                    onChange={() => setPaymentMethod("easypaisa")}
                    className="text-brand-pink focus:ring-brand-pink"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span>EasyPaisa (Advance Transfer)</span>
                    </p>
                    <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                      Account Title: <strong className="text-slate-900">{siteSettings?.easypaisa_title || "Usman Shah"}</strong> | Number:{" "}
                      <strong className="text-slate-900 font-mono">{siteSettings?.easypaisa_number || "03452086160"}</strong>
                    </p>
                  </div>
                </label>

                <label className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                  paymentMethod === "raast" ? "border-brand-pink bg-brand-softPink" : "border-slate-200 hover:bg-slate-50"
                }`}>
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === "raast"}
                    onChange={() => setPaymentMethod("raast")}
                    className="text-brand-pink focus:ring-brand-pink"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-orange-500" />
                      <span>Raast ID (Instant Bank / Wallet Transfer)</span>
                    </p>
                    <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                      Account Title: <strong className="text-slate-900">{siteSettings?.jazzcash_title || "Usman Shah"}</strong> | Raast ID:{" "}
                      <strong className="text-slate-900 font-mono">{siteSettings?.jazzcash_number || siteSettings?.phone || "03452086160"}</strong>
                    </p>
                  </div>
                </label>
              </div>

              {/* Payment Proof Upload for Non-COD */}
              {paymentMethod !== "cod" && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-800">
                    Upload Payment Transfer Screenshot (Receipt)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                    className="text-xs text-slate-600 file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-pink file:text-white hover:file:bg-brand-pinkHover cursor-pointer"
                  />
                  <p className="text-[10px] text-slate-500">Image will be auto-compressed to WebP format for fast upload.</p>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || uploadingProof}
              className="w-full mt-4 bg-brand-pink hover:bg-brand-pinkHover text-white font-black text-sm py-4 px-6 rounded-xl shadow-xl shadow-brand-pink/25 flex items-center justify-center gap-2 transition active:scale-[0.99] disabled:opacity-70"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>
                {isSubmitting ? "Placing Order..." : `PLACE ORDER (Rs. ${grandTotal.toLocaleString()})`}
              </span>
            </button>
          </form>
        </div>

        {/* Right: Order Items Summary */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 pb-3 border-b border-slate-100">
            Order Summary ({cart.length} items)
          </h3>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {cart.map((item) => (
              <div key={item.id} className="py-3 flex items-center gap-3">
                <div className="relative w-14 h-14 rounded-lg bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                  <Image src={item.thumbnail_url} alt={item.title} fill sizes="56px" className="object-cover" unoptimized />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 truncate">{item.title}</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Qty: {item.quantity} {item.selected_size && `• Size: ${item.selected_size}`}
                  </p>
                  <p className="text-xs font-extrabold text-brand-pink mt-1">
                    Rs. {(item.price * item.quantity).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Coupon / Voucher Code */}
          <div className="pt-3 border-t border-slate-200">
            {appliedCoupon ? (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-emerald-600" />
                  <span>
                    Coupon <strong>{appliedCoupon}</strong> Applied (-Rs. {discountAmount.toLocaleString()})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded transition"
                  title="Remove coupon"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="space-y-1.5">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      placeholder="Promo Code (e.g. WELCOME200)"
                      className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl uppercase font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-pink/20 focus:border-brand-pink"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={couponLoading || !couponCode.trim()}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition disabled:opacity-50"
                  >
                    {couponLoading ? "..." : "Apply"}
                  </button>
                </div>
                {couponMessage && (
                  <p className={`text-[11px] font-medium ${couponMessage.isError ? "text-rose-600" : "text-emerald-600"}`}>
                    {couponMessage.text}
                  </p>
                )}
              </form>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-semibold text-slate-900">Rs. {subtotal.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Charges:</span>
              <span>
                {deliveryCharges === 0 ? (
                  <strong className="text-emerald-600 font-bold">FREE</strong>
                ) : (
                  <span className="font-semibold text-slate-900">Rs. {deliveryCharges}</span>
                )}
              </span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span>Discount ({appliedCoupon}):</span>
                <span>- Rs. {discountAmount.toLocaleString()}</span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-black">
              <span className="text-slate-900">Total Payable:</span>
              <span className="text-brand-pink text-base font-black">Rs. {grandTotal.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
