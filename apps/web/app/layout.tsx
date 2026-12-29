import "@fontsource-variable/inter";
import "./globals.css";
export const metadata = { title: "Buchhaltung.ai · Premium Edition" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
