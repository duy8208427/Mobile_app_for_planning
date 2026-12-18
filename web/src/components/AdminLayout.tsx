import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Brand } from "./Brand";
import { Icon, type IconName } from "./Icon";

const groups: { title: string; items: { to: string; label: string; icon: IconName; end?: boolean }[] }[] = [
  {
    title: "Công việc",
    items: [
      { to: "/admin", label: "Tổng quan", icon: "home", end: true },
      { to: "/admin/cases", label: "Hồ sơ vụ việc", icon: "file" },
      { to: "/admin/map", label: "Bản đồ", icon: "map" },
    ],
  },
  {
    title: "Dữ liệu",
    items: [
      { to: "/admin/surveys", label: "Đợt bay", icon: "drone" },
      { to: "/admin/violations", label: "Nghi vấn AI", icon: "scan" },
      { to: "/admin/catalog", label: "Danh mục vi phạm", icon: "list" },
    ],
  },
  {
    title: "Hệ thống",
    items: [
      { to: "/admin/users", label: "Người dùng", icon: "users" },
      { to: "/admin/settings", label: "Cấu hình", icon: "cog" },
    ],
  },
];

function initials(name?: string) {
  return (name || "")
    .split(" ")
    .filter((w, i, all) => w && (i === 0 || i === all.length - 1))
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <a
        href="#main"
        className="sr-only rounded-[10px] bg-white px-4 py-2 font-semibold text-primary focus:not-sr-only focus:absolute focus:z-50 focus:m-2"
      >
        Đến nội dung chính
      </a>
      <aside className="relative flex shrink-0 flex-col gap-3 bg-side px-3 py-3 lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:gap-6 lg:overflow-y-auto lg:py-5">
        <div className="px-2">
          <Brand subtitle="Bảng quản trị" dark />
        </div>
        <nav aria-label="Điều hướng chính" className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-5 lg:overflow-visible">
          {groups.map((g) => (
            <div key={g.title} className="flex gap-1 lg:flex-col lg:gap-0.5">
              <p className="hidden px-3 pb-1 text-xs text-side-muted lg:block">{g.title}</p>
              {g.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex min-h-10 items-center gap-3 whitespace-nowrap rounded-[10px] px-3 text-sm transition-colors ${
                      isActive
                        ? "bg-side-on font-semibold text-white"
                        : "font-medium text-side-text hover:bg-side-on/60"
                    }`
                  }
                >
                  <Icon name={item.icon} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="absolute right-3 top-3 flex items-center gap-2.5 border-side-line lg:static lg:mt-auto lg:border-t lg:px-2 lg:pt-4">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-side-on text-xs font-semibold text-white"
          >
            {initials(user?.full_name)}
          </span>
          <div className="hidden min-w-0 flex-1 leading-tight lg:block" title={user?.email}>
            <p className="truncate text-sm font-semibold text-side-text">{user?.full_name}</p>
            <p className="text-xs text-side-muted">Quản trị viên</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Đăng xuất"
            title="Đăng xuất"
            className="flex h-10 w-10 items-center lg:w-8 justify-center text-side-muted hover:bg-side-on hover:text-white"
            data-testid="logout-button"
          >
            <Icon name="out" />
          </button>
        </div>
      </aside>
      <main id="main" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}
