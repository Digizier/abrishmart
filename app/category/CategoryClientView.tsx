"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Home } from "lucide-react";
import { Product, Subcategory } from "@/lib/types";
import { getProducts, getCategories } from "@/lib/db";
import { useCart } from "@/context/CartContext";
import ProductCard from "@/components/ProductCard";
import { ProductGridSkeleton } from "@/components/Shimmer";
import PaginationBar from "@/components/PaginationBar";

export default function CategoryClientView({
  slug,
  initialSub = "",
}: {
  slug: string;
  initialSub?: string;
}) {
  const { openQuickCheckout, addToCart } = useCart();

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [categoryName, setCategoryName] = useState("Category");
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [selectedSub, setSelectedSub] = useState<string>(initialSub);
  const [sortBy, setSortBy] = useState<"latest" | "price_low" | "price_high">("latest");
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12; // 12 products perfectly fills two full 6-column rows on desktop

  useEffect(() => {
    setSelectedSub(initialSub);
    setCurrentPage(1);
  }, [slug, initialSub]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    async function loadData() {
      setLoading(true);
      const [cats, prodRes] = await Promise.all([
        getCategories(),
        getProducts({
          category: slug,
          subcategory: selectedSub || undefined,
          sortBy,
          offset: (currentPage - 1) * pageSize,
          limit: pageSize,
        }),
      ]);

      const found = cats.find((c) => c.slug === slug);
      if (found) {
        setCategoryName(found.name);
        setSubcategories(found.subcategories || []);
      } else {
        setCategoryName(slug.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()));
        setSubcategories([]);
      }

      setProducts(prodRes.products);
      setTotal(prodRes.total);
      setLoading(false);
    }
    loadData();
  }, [slug, selectedSub, sortBy, currentPage]);

  const totalPages = Math.ceil(total / pageSize) || 1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-slate-500">
        <Link href="/" className="hover:text-brand-pink flex items-center gap-1">
          <Home className="w-3.5 h-3.5" />
          <span>Home</span>
        </Link>
        <span>/</span>
        <Link href="/shop" className="hover:text-brand-pink">
          Shop
        </Link>
        <span>/</span>
        <span className="text-slate-900 font-semibold">{categoryName}</span>
      </nav>

      {/* Category Header */}
      <div className="bg-gradient-to-r from-brand-pink/10 via-rose-50 to-amber-50 rounded-2xl p-6 sm:p-8 border border-brand-pink/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-brand-pink">
            Category Collection
          </span>
          <h1 className="text-xl sm:text-3xl font-black text-slate-900 mt-1">{categoryName}</h1>
          <p className="text-xs text-slate-600 mt-1">
            Showing {products.length} of {total.toLocaleString()} products available with Cash on Delivery across Pakistan.
          </p>
        </div>

        <select
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value as "latest" | "price_low" | "price_high");
            setCurrentPage(1);
          }}
          className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-pink/20 self-start sm:self-auto"
        >
          <option value="latest">Sort: Newest First</option>
          <option value="price_low">Price: Low to High</option>
          <option value="price_high">Price: High to Low</option>
        </select>
      </div>

      {/* Subcategory Pills */}
      {subcategories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedSub("");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition ${
              selectedSub === ""
                ? "bg-brand-pink text-white shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            All {categoryName}
          </button>
          {subcategories.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                setSelectedSub(sub.slug);
                setCurrentPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition ${
                selectedSub === sub.slug
                  ? "bg-brand-pink text-white shadow-sm"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>
      )}

      {/* Product Grid (12 items per page) */}
      {loading ? (
        <ProductGridSkeleton count={12} />
      ) : products.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center space-y-3">
          <p className="text-sm font-bold text-slate-700">No products currently available in this selection.</p>
          {selectedSub ? (
            <button
              type="button"
              onClick={() => {
                setSelectedSub("");
                setCurrentPage(1);
              }}
              className="inline-block bg-brand-pink text-white text-xs font-bold py-2 px-5 rounded-full shadow"
            >
              Show All in {categoryName}
            </button>
          ) : (
            <Link
              href="/shop"
              className="inline-block bg-brand-pink text-white text-xs font-bold py-2 px-5 rounded-full shadow"
            >
              Explore Other Products
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onQuickOrder={(p) => openQuickCheckout(p)}
              onAddToCart={(p) => addToCart(p)}
            />
          ))}
        </div>
      )}

      {/* Windowed Pagination */}
      <PaginationBar
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={(page) => setCurrentPage(page)}
      />
    </div>
  );
}
