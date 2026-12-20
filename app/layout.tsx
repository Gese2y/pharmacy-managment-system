import type { Metadata } from "next";
import "./globals.css";
import "./blue.css";
import "./atlas.css";
import "./journal.css";
import "./orbit.css";
import "./pharmacy.css";

export const metadata: Metadata = {
  title: "Gelead Pharmacy — Addis Ababa",
  description:
    "Explore our pharmacy services and find Gelead Pharmacy in Mebrat Hayil and Wollo Sefer, Addis Ababa.",
};
import { connection } from "next/server";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
