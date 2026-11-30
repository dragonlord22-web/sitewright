import { Route, Switch } from "wouter";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Builder from "./pages/Builder";
import Preview from "./pages/Preview";
import Published from "./pages/Published";

// Accounts are off (webapp-spec.md §1): no login, no register, no Protected
// routes. Anyone with the link can build.
export default function App() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/sites/:id" component={Builder} />
      <Route path="/sites/:id/preview" component={Preview} />
      <Route path="/s/:id" component={Published} />
      <Route>{() => <div className="p-8">Not found</div>}</Route>
    </Switch>
  );
}
