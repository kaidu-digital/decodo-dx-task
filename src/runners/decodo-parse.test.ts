import assert from "node:assert/strict";
import { test } from "node:test";
import { parseProductCards } from "./decodo-parse.ts";

const PAGE = "https://1dronas.lt/produkto-kategorija/orlaiviai/";
const amount = (value: string) =>
  `<span class="woocommerce-Price-amount amount"><bdi><span class="woocommerce-Price-currencySymbol">&euro;</span>${value}</bdi></span>`;
const card = (classes: string, href: string, title: string, price: string) => `
  <div class="product-small col has-hover product type-product ${classes}">
    <div class="col-inner"><div class="box-image"><a href="${href}"><img src="x.jpg" alt="" /></a></div>
      <div class="box-text">
        <p class="name product-title woocommerce-loop-product__title"><a href="${href}" class="woocommerce-LoopProduct-link woocommerce-loop-product__link">${title}</a></p>
        <div class="price-wrapper">${price}</div>
      </div>
    </div>
  </div>`;

// Small hand-made fixture in the shape of the shop's Flatsome/WooCommerce cards.
const FIXTURE = `<html><body><div class="products row">
  ${card("instock", "https://1dronas.lt/produktas/simple/", "Simple &#8211; Drone", `<span class="price">${amount("544,99")}</span>`)}
  ${card("instock product-type-variable", "/produktas/range/", "Range Drone",
    `<span class="price">${amount("589,99")} <span aria-hidden="true">–</span> ${amount("679,99")}<span class="screen-reader-text">Kainų diapazonas</span></span>`)}
  ${card("instock sale", "https://1dronas.lt/produktas/sale/", "Sale Drone",
    `<span class="price"><del>${amount("319,99")}</del> <span class="screen-reader-text">Pradinė kaina</span><ins>${amount("299,99")}</ins></span>`)}
  ${card("outofstock", "https://1dronas.lt/produktas/no-price/", "No Price Drone", `<span class="price"></span>`)}
  ${card("onbackorder", "https://1dronas.lt/produktas/backorder/", "Backorder Drone", `<span class="price">${amount("1.299,00")}</span>`)}
</div>
<div class="widget"><span class="price">${amount("9,99")}</span></div>
</body></html>`;

test("parseProductCards reads every card in page order", () => {
  assert.deepEqual(parseProductCards(FIXTURE, PAGE), [
    { title: "Simple – Drone", price: 544.99, currency: "EUR", availability: "in_stock", url: "https://1dronas.lt/produktas/simple/" },
    { title: "Range Drone", price: 589.99, currency: "EUR", availability: "in_stock", url: "https://1dronas.lt/produktas/range/" },
    { title: "Sale Drone", price: 299.99, currency: "EUR", availability: "in_stock", url: "https://1dronas.lt/produktas/sale/" },
    { title: "No Price Drone", price: null, currency: null, availability: "out_of_stock", url: "https://1dronas.lt/produktas/no-price/" },
    { title: "Backorder Drone", price: 1299, currency: "EUR", availability: "backorder", url: "https://1dronas.lt/produktas/backorder/" },
  ]);
});

test("parseProductCards gives null fields when a card does not show them", () => {
  const bare = `<div class="product type-product"><a href="/produktas/bare/">x</a></div>`;
  assert.deepEqual(parseProductCards(bare, PAGE), [
    { title: null, price: null, currency: null, availability: null, url: "https://1dronas.lt/produktas/bare/" },
  ]);
  assert.deepEqual(parseProductCards("<html><body>No products</body></html>", PAGE), []);
});
