export default function PublicLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#080807] px-4">
      <div className="flex flex-col items-center space-y-6">
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 rounded-full border-2 border-[#2B2A26]"></div>
          <div className="absolute inset-0 rounded-full border-2 border-[#FFEEC8] border-t-transparent animate-spin"></div>
        </div>
        <p className="text-xs font-medium text-[#BDBAB3] uppercase tracking-widest">
          Cargando...
        </p>
      </div>
    </div>
  );
}
