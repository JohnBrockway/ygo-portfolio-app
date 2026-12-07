import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { refreshBinders, useLiveBinders } from "../../data/binders/binders";
import { refreshLists, useLiveLists } from "../../data/lists/lists";
import { syncNow, useLiveSyncStatus } from "../../data/firebase/sync";
import { AccountControl } from "../account/AccountControl";
import { AccountGuardBanner } from "../account/AccountGuardBanner";
import { ErrorBanner } from "./ErrorBanner";
import { ErrorBoundary } from "./ErrorBoundary";
import { GoToCardSearchBar } from "../search/GoToCardSearchBar";
import { SyncIndicator } from "./SyncIndicator";

const NAV_ITEMS = [
  { to: "/sets", label: "Sets" },
  { to: "/cards", label: "Cards" },
  { to: "/lists", label: "Lists" },
  { to: "/binders", label: "Binders" },
  { to: "/settings", label: "Settings" },
];

export function AppShell() {
  const location = useLocation();
  const listsState = useLiveLists();
  const bindersState = useLiveBinders();
  const syncStatus = useLiveSyncStatus();

  // Only matters on a phone, where the search bar is a panel above the bottom bar that the Search button opens. In the
  // sidebar on wide screens the bar is always shown (see .nav-search in index.css) and this stays false.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchPanelRef = useRef<HTMLDivElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);

  // While the panel is open: put the cursor in the text field, and let Escape close it and return to the button.
  useEffect(() => {
    if (!searchOpen) {
      return;
    }

    searchPanelRef.current?.querySelector("input")?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSearchOpen(false);
        searchToggleRef.current?.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [searchOpen]);

  function closeSearch() {
    setSearchOpen(false);
  }

  let searchPanelClassName = "nav-search";
  if (searchOpen) {
    searchPanelClassName += " nav-search-open";
  }

  return (
    <div className="shell">
      <nav className="nav" aria-label="Main">
        <div className="nav-title">Card Tracker</div>
        <div id="nav-search" ref={searchPanelRef} className={searchPanelClassName}>
          <GoToCardSearchBar onSearched={closeSearch} />
        </div>
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} className="nav-link" onClick={closeSearch}>
            {item.label}
          </NavLink>
        ))}
        <button
          ref={searchToggleRef}
          type="button"
          className="nav-link nav-search-toggle"
          aria-controls="nav-search"
          aria-expanded={searchOpen}
          onClick={() => setSearchOpen(!searchOpen)}
        >
          Search
        </button>
        <AccountControl />
        <SyncIndicator />
      </nav>
      <main className="content">
        <ErrorBanner what="lists" state={listsState} retry={refreshLists} />
        <ErrorBanner what="binders" state={bindersState} retry={refreshBinders} />
        <AccountGuardBanner />
        <ErrorBanner
          what="changes"
          message="Couldn't sync with the cloud. Your changes are safe on this device and will be uploaded by the next successful sync."
          state={{
            status: syncStatus.kind === "error" ? "error" : "ready",
            error: syncStatus.kind === "error" ? syncStatus.message : null,
          }}
          retry={syncNow}
        />
        <ErrorBoundary key={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}
