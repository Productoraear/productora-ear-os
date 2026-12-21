import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/security/adminGuard";

export const dynamic = 'force-dynamic';
export const runtime = "nodejs";

function isTestGarbageAffiliate(a: {
    affiliateCode: string;
    companyName: string | null;
    user: { name: string | null; email: string };
}): boolean {
    const hay = `${a.affiliateCode} ${a.companyName ?? ''} ${a.user.name ?? ''} ${a.user.email}`.toLowerCase();
    return /fgafdsgf|ear-fgafdsgf|asdfgh|qwerty|test-garbage/.test(hay);
}

export async function GET(request: Request) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    try {
        const affiliates = await prisma.affiliateProfile.findMany({
            include: {
                user: {
                    select: {
                        name: true,
                        email: true,
                        auraWallet: { select: { balance: true } },
                    },
                },
                ledgers: true,
                referrals: true,
                payouts: true,
            },
            orderBy: { createdAt: "desc" },
        });

        const cleanAffiliates = affiliates.filter((a) => !isTestGarbageAffiliate(a));
        const items = cleanAffiliates.map((a) => {
            const paid = a.ledgers
                .filter((l) => l.status === "PAID")
                .reduce((acc, l) => acc + l.amount, 0);
            const pending = a.ledgers
                .filter((l) => l.status === "PENDING" || l.status === "APPROVED")
                .reduce((acc, l) => acc + l.amount, 0);

            return {
                id: a.id,
                affiliateCode: a.affiliateCode,
                companyName: a.companyName,
                name: a.user.name,
                email: a.user.email,
                phone: a.phone,
                category: a.category,
                tier: a.tier,
                commissionRate: a.commissionRate,
                totalSalesGenerated: a.totalSalesGenerated,
                kycStatus: a.kycStatus,
                isActive: a.isActive,
                walletBalance: a.user.auraWallet?.balance ?? 0,
                commissionsPaid: paid,
                commissionsPending: pending,
                referralsCount: a.referrals.length,
                conversionsCount: a.referrals.filter((r) => r.status === "CONVERTED" || r.status === "PAID").length,
                payoutMethod: a.payoutMethod,
                createdAt: a.createdAt,
            };
        });

        return NextResponse.json({ success: true, count: items.length, affiliates: items });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : "Error cargando afiliados.";
        return NextResponse.json(
            { success: false, error: msg },
            { status: 500 }
        );
    }
}
