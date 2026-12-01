import { Route, Switch } from "wouter";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Builder from "./pages/Builder";
import Preview from "./pages/Preview";
import Published from "./pages/Published";
import Login from "./pages/Login";
import Protected from "./_core/Protected";
import { trpc } from "./_core/trpc";

// "/" shows the builder landing page, or only the chosen site when HOME_SITE is set.
function Root() {
  const home = trpc.sites.homeRef.useQuery(undefined, { refetchOnWindowFocus: false });
  if (home.isLoading) return <div className="min-h-screen" />;
  const ref = home.data?.ref;
  return ref ? <Published refOverride={ref} /> : <Home />;
}

// Accounts: sites belong to the signed-in user. /s/:id stays public.
export default function App() {
  return (
    <Switch>
      <Route path="/" component={Root} />
      <Route path="/login">{() => <Login mode="login" />}</Route>
      <Route path="/signup">{() => <Login mode="signup" />}</Route>
      <Route path="/dashboard">{() => <Protected><Dashboard /></Protected>}</Route>
      <Route path="/sites/:id">{() => <Protected><Builder /></Protected>}</Route>
      <Route path="/sites/:id/preview">{() => <Protected><Preview /></Protected>}</Route>
      <Route path="/s/:id" component={Published} />
      <Route>{() => <div className="p-8">Not found</div>}</Route>
    </Switch>
  );
}
