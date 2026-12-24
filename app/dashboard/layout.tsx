import { DashboardProvider } from "../../components/dashboard/state";
import "./dashboard.css";
import "./work.css";
import "./counter.css";
import "./pulse.css";
import "./rx.css";
import "./operations.css";
import "./sites.css";
import "./purchasing.css";
import "./products.css";
export const metadata = {
  title: "Gelead Pharmacy · Dashboard",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardProvider>{children}</DashboardProvider>;
}
