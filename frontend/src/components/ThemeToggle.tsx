import { Moon, Sun } from "lucide-react";
import { useLang } from "../i18n";
import { useTheme } from "../theme";

// floating: başlığı olmayan səhifələrdə (kabinet, panellər) küncdə üzən düymə
export default function ThemeToggle({ floating = false }: { floating?: boolean }) {
  const { t } = useLang();
  const { theme, toggle } = useTheme();
  const label = theme === "dark" ? t("theme.light") : t("theme.dark");

  return (
    <button
      type="button"
      className={floating ? "theme-toggle floating" : "bag theme-toggle"}
      onClick={toggle}
      aria-label={label}
      title={label}
    >
      {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}
