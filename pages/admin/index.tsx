import Link from "next/link";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import VerificationsManagementPage from "@/components/admin/verifications";

export default function AdminDashboard() {
  return (
    <div className="p-16">
      <h1 className="text-2xl font-bold mb-2">Admin Dashboard</h1>
      <p className="text-gray-600 mb-4">Welcome back, Admin! Here’s what’s happening.</p>

      <Tabs defaultValue="users">
        <TabsList className="mb-6">
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="posts">Posts</TabsTrigger>
          <TabsTrigger value="subscriptions">Subscriptions</TabsTrigger>
          <TabsTrigger value="verifications">Verifications</TabsTrigger>
          <TabsTrigger value="partners">Partners</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <h2 className="text-xl font-semibold mb-2">User Management</h2>
          <p>View and manage all user profiles. <Link href="/admin/users" className="text-blue-600 hover:underline">Manage Users</Link></p>
        </TabsContent>

        <TabsContent value="subscriptions">
          <h2 className="text-xl font-semibold mb-2">Subscription Management</h2>
          <p>Manually activate user subscriptions. <Link href="/admin/subscriptions" className="text-blue-600 hover:underline">Manage Subscriptions</Link></p>
          <p>Tune how the Trust Score is computed per professional type. <Link href="/admin/scoring" className="text-blue-600 hover:underline">Trust Score configuration</Link></p>
        </TabsContent>

        <TabsContent value="reports">
          <h2 className="text-xl font-semibold mb-2">Reports and requests</h2>
          <p>Handle reports from members and account deletion requests. <Link href="/admin/reports" className="text-blue-600 hover:underline">Open reports</Link></p>
        </TabsContent>

        <TabsContent value="partners">
          <h2 className="text-xl font-semibold mb-2">Partner Approvals</h2>
          <p>Approve organizations that may issue assessed-by credentials and confirm placements. <Link href="/admin/partners" className="text-blue-600 hover:underline">Review partner requests</Link></p>
        </TabsContent>

        <TabsContent value="verifications">
          <VerificationsManagementPage />
        </TabsContent>

        <TabsContent value="posts">
          <h2 className="text-xl font-semibold mb-2">Post Management</h2>
          <p>Remove posts that break the rules.{" "}
            <Link href="/admin/posts" className="text-green-600 hover:underline">
              Manage Posts
            </Link>
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
