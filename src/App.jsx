import React, { Suspense, lazy } from "react";
import {
  createBrowserRouter,
  RouterProvider,
} from "react-router-dom";
import useToken, { TokenProvider } from "./features/authentication/hooks/useToken.jsx";
import DataLoading from "./components/dataLoading.jsx";

const CHUNK_RELOAD_KEY = "ph:chunk-reload";

const isChunkLoadError = (error) => {
  const message = error?.message?.toLowerCase?.() ?? "";

  return message.includes("failed to fetch dynamically imported module")
    || message.includes("error loading dynamically imported module")
    || message.includes("importing a module script failed")
    || message.includes("chunkloaderror")
    || message.includes("loading chunk");
};

const reloadForChunkError = (error) => {
  if (!isChunkLoadError(error)) {
    throw error;
  }

  const hasReloaded = sessionStorage.getItem(CHUNK_RELOAD_KEY) === "true";

  if (!hasReloaded) {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, "true");
    window.location.reload();
    return new Promise(() => {});
  }

  sessionStorage.removeItem(CHUNK_RELOAD_KEY);
  throw error;
};

const loadRouteModule = async (importer) => {
  try {
    const mod = await importer();
    sessionStorage.removeItem(CHUNK_RELOAD_KEY);
    return mod;
  } catch (error) {
    return reloadForChunkError(error);
  }
};

const safeLazy = (importer) => lazy(() => loadRouteModule(importer));

const AppLoading = ({ title }) => <DataLoading title={title} />;

// Direct render pages (auth guards)
const Login = safeLazy(() => import("./pages/account/login.jsx"));
const CreateAccount = safeLazy(() => import("./pages/account/createAccount.jsx"));
const EnvironmentLogin = safeLazy(() => import("./pages/account/environmentLogin.jsx"));
const ForgotPassword = safeLazy(() => import("./pages/account/forgotPassword.jsx"));
const ResetPassword = safeLazy(() => import("./pages/account/resetpassword.jsx"));

// Layouts
const Layout = safeLazy(() => import("./pages/layout.jsx"));
const AccountLayout = safeLazy(() => import("./pages/accountLayout.jsx"));
const CustomerLayout = safeLazy(() => import("./pages/customerLayout.jsx"));

/** Helper: wraps a dynamic import into a lazy route */
const lazyRoute = (importer) => async () => {
  const mod = await loadRouteModule(importer);
  return { Component: mod.default ?? mod.Component };
};

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, lazy: lazyRoute(() => import("./pages/home/home.jsx")) },
      // Customers / Inventory
      { path: "customers", lazy: lazyRoute(() => import("./pages/customers/customers.jsx")) },
      { path: "customers/new", lazy: lazyRoute(() => import("./pages/customers/newCustomer.jsx")) },

      { path: "inventory/stores", lazy: lazyRoute(() => import("./pages/inventory/stores.jsx")) },
      { path: "inventory/categories", lazy: lazyRoute(() => import("./pages/inventory/categories.jsx")) },
      { path: "inventory/products", lazy: lazyRoute(() => import("./pages/inventory/products.jsx")) },
      { path: "inventory/products/new", lazy: lazyRoute(() => import("./pages/inventory/newProduct.jsx")) },
      { path: "inventory/products/:productId/general", lazy: lazyRoute(() => import("./pages/inventory/productDetail.jsx")) },
      { path: "inventory/products/:productId/data", lazy: lazyRoute(() => import("./pages/inventory/productData.jsx")) },
      { path: "inventory/products/:productId/pricing", lazy: lazyRoute(() => import("./pages/inventory/productPricing.jsx")) },
      { path: "inventory/products/:productId/variants", lazy: lazyRoute(() => import("./pages/inventory/productVariants.jsx")) },
      { path: "inventory/products/:productId/images", lazy: lazyRoute(() => import("./pages/inventory/productImages.jsx")) },
      { path: "inventory/products/:productId/bom", lazy: lazyRoute(() => import("./pages/inventory/productBom.jsx")) },

      // Commissions
      { path: "commissions/periods", lazy: lazyRoute(() => import("./pages/commissions/periods.jsx")) },
      { path: "commissions/periods/:periodId/summary", lazy: lazyRoute(() => import("./pages/commissions/periodDetail.jsx")) },
      { path: "commissions/periods/:periodId/volumesummary", lazy: lazyRoute(() => import("./pages/commissions/volumesummary.jsx")) },
      { path: "commissions/periods/:periodId/bonusDetail/:bonusId", lazy: lazyRoute(() => import("./pages/commissions/bonusDetail.jsx")) },
      { path: "commissions/periods/:periodId/rankDetail/:rankId", lazy: lazyRoute(() => import("./pages/commissions/rankDetail.jsx")) },
      { path: "commissions/payables", lazy: lazyRoute(() => import("./pages/commissions/payables/payables.jsx")) },
      { path: "commissions/payables2", lazy: lazyRoute(() => import("./pages/commissions/payables2/payables2.jsx")) },
      { path: "commissions/paid", lazy: lazyRoute(() => import("./pages/commissions/paymentHistory.jsx")) },
      { path: "commissions/paid/:batchId", lazy: lazyRoute(() => import("./pages/commissions/paymentHistoryDetail.jsx")) },
      { path: "compensationPlans", lazy: lazyRoute(() => import("./pages/commissions/planList.jsx")) },
      { path: "compensationPlan/:planId", lazy: lazyRoute(() => import("./pages/commissions/planOverview.jsx")) },

      // Tools / Reports
      { path: "media", lazy: lazyRoute(() => import("./pages/tools/mediaList.jsx")) },
      { path: "media/categories", lazy: lazyRoute(() => import("./pages/tools/mediaCategories.jsx")) },
      { path: "schedule", lazy: lazyRoute(() => import("./pages/tools/schedule.jsx")) },
      { path: "training", lazy: lazyRoute(() => import("./pages/tools/training.jsx")) },
      { path: "training/:courseId", lazy: lazyRoute(() => import("./pages/tools/editCourse.jsx")) },

      { path: "reports", lazy: lazyRoute(() => import("./pages/reports/reports.jsx")) },
      { path: "reports/graphQL", lazy: lazyRoute(() => import("./pages/reports/reportQuery.jsx")) },
      { path: "reports/new", lazy: lazyRoute(() => import("./pages/reports/editReport.jsx")) },
      { path: "reports/:reportId", lazy: lazyRoute(() => import("./pages/reports/report.jsx")) },
      { path: "reports/:reportId/edit", lazy: lazyRoute(() => import("./pages/reports/editReport.jsx")) },

      { path: "query", lazy: lazyRoute(() => import("./pages/reports/reportQuery.jsx")) },
      { path: "tools/adjustments", lazy: lazyRoute(() => import("./pages/tools/adjustments.jsx")) },

      // Settings
      { path: "settings/users", lazy: lazyRoute(() => import("./pages/settings/users.jsx")) },
      { path: "settings/theme", lazy: lazyRoute(() => import("./pages/settings/theme.jsx")) },
      { path: "settings/navigation", lazy: lazyRoute(() => import("./pages/settings/navigation.jsx")) },
      { path: "settings/pages/:pageId/widgets/:widgetId", lazy: lazyRoute(() => import("./pages/settings/editWidget.jsx")) },
      { path: "settings/pages", lazy: lazyRoute(() => import("./pages/settings/pages.jsx")) },
      { path: "settings/pages/:pageId", lazy: lazyRoute(() => import("./pages/settings/pageSettings/customerDetailSettings.jsx")) },
      { path: "settings/pages/tree/:treeId", lazy: lazyRoute(() => import("./pages/settings/pageSettings/treeSettings.jsx")) },
      { path: "settings/widgets", lazy: lazyRoute(() => import("./pages/settings/widgets.jsx")) },
      { path: "settings/widgets/:widgetId", lazy: lazyRoute(() => import("./pages/settings/editWidget.jsx")) },
      { path: "settings/email/providers", lazy: lazyRoute(() => import("./pages/settings/emailSettings.jsx")) },
      { path: "settings/email/content", lazy: lazyRoute(() => import("./pages/settings/emailContent.jsx")) },
      { path: "settings/payments", lazy: lazyRoute(() => import("./pages/settings/payments.jsx")) },
      { path: "settings/regions", lazy: lazyRoute(() => import("./pages/settings/regions.jsx")) },
      { path: "settings/regions/new", lazy: lazyRoute(() => import("./pages/settings/regionDetail.jsx")) },
      { path: "settings/regions/:regionId", lazy: lazyRoute(() => import("./pages/settings/regionDetail.jsx")) },
      { path: "settings/countries", lazy: lazyRoute(() => import("./pages/settings/countries.jsx")) },
      { path: "settings/currency", lazy: lazyRoute(() => import("./pages/settings/currency.jsx")) },
      { path: "settings/salestax", lazy: lazyRoute(() => import("./pages/settings/salesTax.jsx")) },
      { path: "settings/statuses", lazy: lazyRoute(() => import("./pages/settings/statuses.jsx")) },
      { path: "settings/company", lazy: lazyRoute(() => import("./pages/settings/company.jsx")) },
      { path: "settings/trees", lazy: lazyRoute(() => import("./pages/settings/placementRules.jsx")) },
      { path: "settings/orderstatuses", lazy: lazyRoute(() => import("./pages/settings/orderStatuses.jsx")) },

      // Other
      { path: "page/:pageId", lazy: lazyRoute(() => import("./pages/corporatePage.jsx")) },
      { path: "*", lazy: lazyRoute(() => import("./pages/nopage.jsx")) },
    ],
  },
  {
    path: "/account",
    element: <AccountLayout />,
    children: [
      { index: true, lazy: lazyRoute(() => import("./pages/account/environments/environmentList.jsx")) },
      { path: "profile", lazy: lazyRoute(() => import("./pages/account/profile.jsx")) },
      { path: "security", lazy: lazyRoute(() => import("./pages/account/security.jsx")) },
      { path: "environments", lazy: lazyRoute(() => import("./pages/account/environments/environmentList.jsx")) },
      { path: "environments/:id", lazy: lazyRoute(() => import("./pages/account/environments/environementDetail.jsx")) },
      { path: "environments/:environmentId/webhooklogs/:subscriptionId", lazy: lazyRoute(() => import("./pages/account/environments/webHookLogs.jsx")) },
	      { path: "invoices", lazy: lazyRoute(() => import("./pages/account/invoices.jsx")) },
	      { path: "pricing-tiers", lazy: lazyRoute(() => import("./pages/account/pricingTiers.jsx")) },
	      { path: "subscription", lazy: lazyRoute(() => import("./pages/account/subscription.jsx")) },
      { path: "compensationplans", lazy: lazyRoute(() => import("./pages/account/compensationPlans.jsx")) },
      { path: "compensationplans/:id/detail", lazy: lazyRoute(() => import("./pages/account/compensationPlan.jsx")) },
      { path: "users", lazy: lazyRoute(() => import("./pages/account/users.jsx")) },
      { path: "roles", lazy: lazyRoute(() => import("./pages/account/roles.jsx")) },
      { path: "logs", lazy: lazyRoute(() => import("./pages/account/logs.jsx")) },
    ],
  },

  // Customer routes
  {
    path: "/customers/:customerId",
    element: <CustomerLayout />,
    children: [
      { path: "team", lazy: lazyRoute(() => import("./pages/customers/teamList.jsx")) },
      { path: "edit", lazy: lazyRoute(() => import("./pages/customers/editCustomer.jsx")) },
      { path: "summary", lazy: lazyRoute(() => import("./pages/customers/summary.jsx")) },
      { path: "details", lazy: lazyRoute(() => import("./pages/customers/customerDetail.jsx")) },
      { path: "dashboard", lazy: lazyRoute(() => import("./pages/customers/dashboard.jsx")) },
      { path: "orders", lazy: lazyRoute(() => import("./pages/customers/customerOrders.jsx")) },
      { path: "autoships", lazy: lazyRoute(() => import("./pages/customers/autoships.jsx")) },
      { path: "orders/:orderId", lazy: lazyRoute(() => import("./pages/customers/orderDetail.jsx")) },
      { path: "orders/:orderId/pages/:pageId", lazy: lazyRoute(() => import("./pages/customers/orderDetail.jsx")) },
      { path: "orders/:orderId/edit", lazy: lazyRoute(() => import("./pages/customers/editOrder.jsx")) },
      { path: "shop", lazy: lazyRoute(() => import("./pages/customers/shop.jsx")) },
      { path: "checkout", lazy: lazyRoute(() => import("./pages/customers/checkout.jsx")) },
      { path: "training", lazy: lazyRoute(() => import("./pages/tools/training.jsx")) },
      { path: "training/:courseId", lazy: lazyRoute(() => import("./pages/customers/course.jsx")) },
      { path: "account/profile", lazy: lazyRoute(() => import("./pages/customers/account/profile.jsx")) },
      { path: "account/security", lazy: lazyRoute(() => import("./pages/customers/account/security.jsx")) },
      { path: "account/moneyin", lazy: lazyRoute(() => import("./pages/customers/account/moneyIn.jsx")) },
      { path: "account/moneyout", lazy: lazyRoute(() => import("./pages/customers/account/moneyOut.jsx")) },
      { path: "account/treesettings", lazy: lazyRoute(() => import("./pages/customers/account/treeSettings.jsx")) },
      { path: "commissions", lazy: lazyRoute(() => import("./pages/customers/commissionsDetail.jsx")) },
      { path: "commissions/:bonusId", lazy: lazyRoute(() => import("./pages/customers/commissionsBonusDetail.jsx")) },
      { path: "tree/:treeId", lazy: lazyRoute(() => import("./pages/customers/customerTree.jsx")) },
      { path: "fan/:treeId", lazy: lazyRoute(() => import("./pages/customers/customerFanTree.jsx")) },
      { path: "placements", lazy: lazyRoute(() => import("./pages/customers/placementSuite.jsx")) },
      { path: "reports", lazy: lazyRoute(() => import("./pages/reports/reports.jsx")) },
      { path: "reports/:reportId", lazy: lazyRoute(() => import("./pages/reports/report.jsx")) },
      { path: "media", lazy: lazyRoute(() => import("./pages/tools/mediaList.jsx")) },
      { path: ":pageId", lazy: lazyRoute(() => import("./pages/customers/customerPage.jsx")) },
    ],
  },
]);

function App() {
  const { token, setToken, clearToken, initializing, requiresEnvironmentSelection } = useToken();
  const path = window.location.pathname.toLowerCase();
  const isEnvironmentDetailPath = /^\/account(?:\/|$)/.test(path);

  // Auth redirects handled before router
  if (path.replace(/\/$/, "") === "/account/createaccount") {
    return (
      <Suspense fallback={<AppLoading title="Loading account creation" />}>
        <CreateAccount />
      </Suspense>
    );
  }
  if (path === "/account/forgotpassword") {
    return (
      <Suspense fallback={<AppLoading title="Loading password recovery" />}>
        <ForgotPassword />
      </Suspense>
    );
  }
  if (path === "/account/resetpassword") {
    return (
      <Suspense fallback={<AppLoading title="Loading password reset" />}>
        <ResetPassword />
      </Suspense>
    );
  }

  if (initializing) {
    return <AppLoading title="Signing in" />;
  }

  if (!token) {
    return (
      <Suspense fallback={<AppLoading title="Loading sign in" />}>
        <Login setToken={setToken} />
      </Suspense>
    );
  }
  if (!token.environmentId || requiresEnvironmentSelection) {
    if (isEnvironmentDetailPath) {
      return (
        <TokenProvider clearToken={clearToken}>
          <RouterProvider router={router} fallbackElement={<AppLoading title="Loading page" />} />
        </TokenProvider>
      );
    }
    return (
      <Suspense fallback={<AppLoading title="Loading environment access" />}>
        <EnvironmentLogin setToken={setToken} clearToken={clearToken} />
      </Suspense>
    );
  }

  return (
    <TokenProvider clearToken={clearToken}>
      <RouterProvider router={router} fallbackElement={<AppLoading title="Loading page" />} />
    </TokenProvider>
  );
}

export default App;
