import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { AuthBar } from "../auth/AuthBar";
import { PublicFooter } from "../components/public/PublicFooter";
import {
  filterPriceGroups,
  priceGroups,
} from "../features/pricing/pricingData";
import { Seo } from "../seo/Seo";
import { SITE_URL, pricingSeo } from "../seo/seoConfig";
import { useMobileNavigationDrawer } from "../hooks/useMobileNavigationDrawer";
import styles from "./PricingPage.module.css";

const pricingStructuredData = [
  {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: pricingSeo.title,
    description: pricingSeo.description,
    url: `${SITE_URL}/bang-gia`,
    inLanguage: "vi-VN",
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: "Bảng giá",
        item: `${SITE_URL}/bang-gia`,
      },
    ],
  },
];

export function PricingPage() {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMenuDrawerRef = useRef<HTMLDivElement>(null);
  useMobileNavigationDrawer(
    mobileMenuOpen,
    () => setMobileMenuOpen(false),
    mobileMenuButtonRef,
    mobileMenuDrawerRef,
  );

  const visibleGroups = useMemo(() => {
    const groups =
      activeCategory === "all"
        ? priceGroups
        : priceGroups.filter((group) => group.id === activeCategory);
    return filterPriceGroups(groups, query);
  }, [activeCategory, query]);

  return (
    <div className={`site-shell ${styles.page}`}>
      <Seo {...pricingSeo} jsonLd={pricingStructuredData} />
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Trang chủ DentaVie">
          <img
            src="/branding/dentavie-logo-horizontal-white.png"
            alt="DentaVie"
          />
        </Link>
        <nav className="main-nav" aria-label="Điều hướng bảng giá">
          <Link className="active" to="/bang-gia">
            Bảng giá
          </Link>
          <Link to="/ve-dentavie">Về DentaVie</Link>
          <Link to="/#chi-nhanh">Chi nhánh</Link>
          <Link to="/#lien-he">Liên hệ</Link>
        </nav>
        <div className="header-actions">
          <AuthBar />
          <button
            ref={mobileMenuButtonRef}
            className={`mobile-menu-btn ${mobileMenuOpen ? "open" : ""}`}
            type="button"
            aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu điều hướng"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <div
        ref={mobileMenuDrawerRef}
        className={`mobile-nav-drawer ${mobileMenuOpen ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!mobileMenuOpen}
        tabIndex={-1}
        aria-label="Menu di động"
      >
        <nav
          className="mobile-nav-links"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('a')) setMobileMenuOpen(false)
          }}
        >
          <Link to="/bang-gia">Bảng giá</Link>
          <Link to="/ve-dentavie">Về DentaVie</Link>
          <Link to="/#chi-nhanh">Hệ thống chi nhánh</Link>
          <Link to="/#lien-he">Thông tin liên hệ</Link>
        </nav>
      </div>

      <main className="pricing-main">
        <section className="pricing-hero">
          <nav className="clinic-breadcrumb" aria-label="Đường dẫn trang">
            <Link to="/">Trang chủ</Link>
            <span>/</span>
            <strong>Bảng giá</strong>
          </nav>
          <div className="pricing-hero-grid">
            <div>
              <p className="eyebrow">Chi phí rõ ràng</p>
              <h1>Bảng giá dịch vụ nha khoa</h1>
              <p>Tham khảo chi phí trước khi chọn chi nhánh và đặt lịch.</p>
            </div>
            <div className="pricing-hero-note">
              <strong>Giá minh bạch, tư vấn trước điều trị</strong>
              <p>
                Chi phí cuối cùng được xác nhận sau khi bác sĩ thăm khám và lập
                kế hoạch phù hợp.
              </p>
            </div>
          </div>
        </section>

        <section className="pricing-content" aria-labelledby="price-list-title">
          <div className="pricing-toolbar">
            <div>
              <p className="eyebrow">Danh mục dịch vụ</p>
              <h2 id="price-list-title">Tra cứu mức giá tham khảo</h2>
            </div>
            <label className="pricing-search">
              <span>Tìm dịch vụ</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ví dụ: niềng răng, Implant…"
              />
            </label>
          </div>

          <div className="pricing-tabs" aria-label="Lọc nhóm dịch vụ">
            <button
              className={activeCategory === "all" ? "active" : ""}
              type="button"
              aria-pressed={activeCategory === "all"}
              onClick={() => setActiveCategory("all")}
            >
              Tất cả
            </button>
            {priceGroups.map((group) => (
              <button
                className={activeCategory === group.id ? "active" : ""}
                type="button"
                key={group.id}
                aria-pressed={activeCategory === group.id}
                onClick={() => setActiveCategory(group.id)}
              >
                {group.title}
              </button>
            ))}
          </div>

          {visibleGroups.length ? (
            <div className="price-group-list">
              {visibleGroups.map((group, index) => (
                <article className="price-group" id={group.id} key={group.id}>
                  <header>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <h3>{group.title}</h3>
                      <p>{group.description}</p>
                    </div>
                  </header>
                  <div className="price-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Dịch vụ</th>
                          <th>Đơn vị</th>
                          <th>Giá tham khảo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.items.map((item) => (
                          <tr key={item.name}>
                            <td data-label="Dịch vụ">{item.name}</td>
                            <td data-label="Đơn vị">{item.unit}</td>
                            <td data-label="Giá tham khảo">
                              <strong>{item.price}</strong>
                              {item.note && <small>{item.note}</small>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="pricing-empty">Không tìm thấy dịch vụ phù hợp.</p>
          )}

          <aside className="pricing-disclaimer">
            <strong>Lưu ý về chi phí điều trị</strong>
            <p>
              Giá mang tính tham khảo. Bác sĩ sẽ xác nhận chi phí sau thăm khám
              và trước khi điều trị.
            </p>
            <Link to="/#chi-nhanh">Chọn chi nhánh để được tư vấn</Link>
          </aside>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
