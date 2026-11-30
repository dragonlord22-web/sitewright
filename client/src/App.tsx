import { Route, Switch } from "wouter";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Builder from "./pages/Builder";
import Preview from "./pages/Preview";
import Published from "./pages/Published";
import { trpc } from "./_core/trpc";

// "/" shows the builder landing page, or only the chosen site when HOME_SITE is set.
function Root() {
  const home = trpc.sites.homeRef.useQuery(undefined, { refetchOnWindowFocus: false });
  if (home.isLoading) return <div className="min-h-screen" />;
  const ref = home.data?.ref;
  return ref ? <Published refOverride={ref} /> : <Home />;
}

// Accounts are off (webapp-spec.md §1): no login, no register, no Protected
// routes. Anyone with the link can build.
export default function App() {
  return (
    <Switch>
      <Route path="/" component={Root} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/sites/:id" component={Builder} />
      <Route path="/sites/:id/preview" component={Preview} />
      <Route path="/s/:id" component={Published} />
      <Route>{() => <div className="p-8">Not found</div>}</Route>
    </Switch>
  );
}
