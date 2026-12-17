package routes

import (
	"starter/backend/handlers"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupBPJSRoutes configures all BPJS-related routes
func SetupBPJSRoutes(api *gin.RouterGroup) {
	// Token-authenticated long-poll relay for Windows Tray App client
	api.GET("/bpjs/fingerprint/relay/poll", handlers.PollBPJSFingerprintRelay)

	bpjs := api.Group("/bpjs")
	{
		// Protected routes - require authentication
		bpjs.Use(middleware.AuthMiddleware())

		// Config routes (admin / config / tools)
		config := bpjs.Group("/config")
		config.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.tools.view"))
		{
			config.GET("", handlers.GetBPJSConfig)
			config.PUT("", middleware.RequirePermission("integrations.manage"), handlers.UpdateBPJSConfig)
			config.POST("/init", middleware.RequirePermission("integrations.manage"), handlers.InitBPJSConfig)
		}

		// Test connection
		bpjs.GET("/test-connection", middleware.RequireAnyPermission("integrations.view", "bpjs.tools.view", "bpjs.api_tester.view"), handlers.TestBPJSConnection)

		// API Tester (like Postman)
		bpjs.POST("/api-test", middleware.RequireAnyPermission("integrations.view", "bpjs.api_tester.view"), handlers.BPJSAPITester)

		referensi := bpjs.Group("/referensi")
		referensi.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.tools.view", "bpjs.queue.view", "rooms.update", "rooms.view"))
		{
			referensi.GET("/poli", handlers.GetBPJSReferensiPoli)
			referensi.GET("/dokter", handlers.GetBPJSReferensiDokter)
			referensi.GET("/jadwal-dokter", handlers.GetBPJSJadwalDokter)
			referensi.POST("/jadwal-dokter", handlers.UpdateBPJSJadwalDokter)
		}

		// Sync logs
		logs := bpjs.Group("/logs")
		logs.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.logs.view"))
		{
			logs.GET("", handlers.GetBPJSSyncLogs)
			logs.GET("/stats", handlers.GetBPJSSyncStats)
		}

		// Poli & Doctor mapping (GET open for authenticated selects/lookups)
		mapping := bpjs.Group("/mapping")
		{
			// Poli mapping
			mapping.GET("/poli", handlers.GetBPJSPoliMappings)
			mapping.POST("/poli", middleware.RequirePermission("integrations.manage"), handlers.CreateBPJSPoliMapping)
			mapping.PUT("/poli/:id", middleware.RequirePermission("integrations.manage"), handlers.UpdateBPJSPoliMapping)
			mapping.DELETE("/poli/:id", middleware.RequirePermission("integrations.manage"), handlers.DeleteBPJSPoliMapping)

			// Doctor mapping
			mapping.GET("/dokter", handlers.GetBPJSDoctorMappings)
			mapping.POST("/dokter", middleware.RequirePermission("integrations.manage"), handlers.CreateBPJSDoctorMapping)
			mapping.PUT("/dokter/:id", middleware.RequirePermission("integrations.manage"), handlers.UpdateBPJSDoctorMapping)
			mapping.DELETE("/dokter/:id", middleware.RequirePermission("integrations.manage"), handlers.DeleteBPJSDoctorMapping)
			mapping.POST("/dokter/sync", middleware.RequirePermission("integrations.manage"), handlers.SyncBPJSDoctorFromReferensi)
		}

		// BPJS Queue management (antrian MJKN)
		queue := bpjs.Group("/queue")
		queue.Use(middleware.RequireAnyPermission("registrations.view", "bpjs.queue.view"))
		{
			queue.GET("", handlers.GetBPJSQueues)
			queue.GET("/registration/:id", handlers.GetBPJSQueueByRegistration)
			queue.GET("/visit/:id", handlers.GetBPJSQueueByVisit)
			queue.POST("/:id/checkin", middleware.RequirePermission("registrations.update"), handlers.ActivateBPJSQueueCheckin)
			queue.POST("/:id/send-task", middleware.RequirePermission("registrations.update"), handlers.SendBPJSTaskManual)
			queue.POST("/:id/retry-add", middleware.RequirePermission("registrations.update"), handlers.RetryAddAntrean)
			queue.POST("/:id/cancel", middleware.RequirePermission("registrations.delete"), handlers.CancelBPJSQueue)
		}

		// Antrian Online (direct BPJS Antrian API calls)
		antrean := bpjs.Group("/antrean")
		antrean.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.queue.view", "bpjs.tools.view"))
		{
			antrean.GET("/pendaftaran/:tanggal", handlers.GetBPJSPendaftaranAntrean)
			antrean.GET("/pendaftaran-aktif", handlers.GetBPJSPendaftaranAktif)
			antrean.GET("/pendaftaran-detail/:kodebooking", handlers.GetBPJSPendaftaranByKodeBooking)
			antrean.POST("/add", handlers.AntreanAddManual)
			antrean.POST("/farmasi/add", handlers.AntreanFarmasiAdd)
			antrean.POST("/updatewaktu", handlers.AntreanUpdateWaktuDirect)
			antrean.POST("/getlisttask", handlers.GetBPJSListTask)
			antrean.POST("/batal", middleware.RequirePermission("registrations.delete"), handlers.BatalAntreanOnline)
			antrean.GET("/dashboard/tanggal/:tanggal/:waktu", handlers.GetBPJSDashboardTanggal)
			antrean.GET("/dashboard/bulan/:bulan/:tahun/:waktu", handlers.GetBPJSDashboardBulan)
		}

		// ==================== VCLAIM ====================
		// Peserta & Rujukan lookup (accessible from patient detail/forms as well as registrations and BPJS monitoring)
		vclaimPeserta := bpjs.Group("/vclaim/peserta")
		vclaimPeserta.Use(middleware.RequireAnyPermission("registrations.view", "patients.view", "patients.create", "patients.update", "bpjs.tools.view", "bpjs.sep.view", "bpjs.spri.view", "bpjs.kontrol.view", "bpjs.rujukan.view"))
		{
			vclaimPeserta.GET("/nokartu/:noKartu", handlers.VClaimGetPesertaByNoKartu)
			vclaimPeserta.GET("/nik/:nik", handlers.VClaimGetPesertaByNIK)
		}

		vclaimRujukanRead := bpjs.Group("/vclaim/rujukan")
		vclaimRujukanRead.Use(middleware.RequireAnyPermission("registrations.view", "patients.view", "patients.create", "patients.update", "bpjs.tools.view", "bpjs.rujukan.view", "bpjs.sep.view"))
		{
			vclaimRujukanRead.GET("/nomor/:noRujukan", handlers.VClaimGetRujukanByNomor)
			vclaimRujukanRead.GET("/peserta/:noKartu", handlers.VClaimGetRujukanByPeserta)
			vclaimRujukanRead.GET("/jumlah-sep", handlers.VClaimGetRujukanJumlahSEP)
			vclaimRujukanRead.GET("/keluar", handlers.VClaimGetListRujukanKeluar)
			vclaimRujukanRead.GET("/keluar/:noRujukan", handlers.VClaimGetRujukanKeluarByNomor)
		}

		vclaimFingerprint := bpjs.Group("/vclaim/fingerprint")
		vclaimFingerprint.Use(middleware.RequireAnyPermission("registrations.view", "patients.view", "patients.create", "patients.update", "bpjs.tools.view"))
		{
			vclaimFingerprint.GET("/peserta/:noKartu", handlers.VClaimGetFingerPrint)
			vclaimFingerprint.GET("/list", handlers.VClaimGetListFingerPrint)
			vclaimFingerprint.GET("/random-question/:noKartu", handlers.VClaimGetFingerPrintRandomQuestion)
			vclaimFingerprint.POST("/random-answer", handlers.VClaimPostFingerPrintRandomAnswer)
		}

		vclaim := bpjs.Group("/vclaim")
		vclaim.Use(middleware.RequireAnyPermission("registrations.view", "medical_records.view", "bpjs.tools.view", "bpjs.sep.view", "bpjs.spri.view", "bpjs.kontrol.view", "bpjs.rujukan.view"))
		{
			// Rujukan
			vclaim.GET("/rujukan/list", handlers.GetRujukanList)
			vclaim.GET("/rujukan/visit/:visitId", handlers.VClaimGetRujukanByVisit)
			vclaim.POST("/rujukan/v1", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), handlers.VClaimCreateRujukanV1)
			vclaim.PUT("/rujukan/v1/:noRujukan", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), handlers.VClaimUpdateRujukanV1)
			vclaim.POST("/rujukan/v2", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), handlers.VClaimCreateRujukanV2)
			vclaim.PUT("/rujukan/v2/:noRujukan", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), handlers.VClaimUpdateRujukanV2)
			vclaim.DELETE("/rujukan/:noRujukan", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), handlers.VClaimDeleteRujukan)
			vclaim.POST("/rujukan/khusus", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), handlers.VClaimInsertRujukanKhusus)
			vclaim.DELETE("/rujukan/khusus", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), handlers.VClaimDeleteRujukanKhusus)
			vclaim.GET("/rujukan/spesialistik", handlers.VClaimGetRujukanSpesialistik)
			vclaim.GET("/rujukan/sarana", handlers.VClaimGetRujukanSarana)
			vclaim.GET("/rujukan/khusus", handlers.VClaimGetListRujukanKhusus)
			vclaim.GET("/rujukan/last-sep/:noRujukan", handlers.VClaimGetRujukanLastSEP)

			// SEP
			vclaim.POST("/sep", middleware.RequirePermission("registrations.create"), handlers.VClaimCreateSEP)
			vclaim.POST("/sep/import", middleware.RequirePermission("registrations.create"), handlers.VClaimImportSEP)
			vclaim.POST("/sep/approval", middleware.RequirePermission("registrations.update"), handlers.VClaimApprovalSEP)   // Approval SEP backdate/finger print
			vclaim.POST("/sep/pengajuan", middleware.RequirePermission("registrations.update"), handlers.VClaimPengajuanSEP) // Pengajuan SEP backdate/finger print
			vclaim.GET("/sep/:noSEP", handlers.VClaimGetSEP)
			vclaim.GET("/sep/cbg/:noSEP", handlers.VClaimGetSEPCBG)
			vclaim.GET("/sep/internal/:noSEP", handlers.VClaimGetSEPInternal)
			vclaim.DELETE("/sep/internal", middleware.RequirePermission("registrations.delete"), handlers.VClaimDeleteSEPInternal)
			vclaim.GET("/sep/update-tgl-pulang", handlers.VClaimGetListUpdateTglPulangSEP)
			vclaim.PUT("/sep/update-tgl-pulang", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), handlers.VClaimUpdateTglPulangSEP2)
			vclaim.GET("/sep/suplesi-jr/:noKartu", handlers.VClaimGetSuplesiJasaRaharja)
			vclaim.GET("/sep/kll-induk/:noKartu", handlers.VClaimGetKLLInduk)
			vclaim.PUT("/sep/:noSEP", middleware.RequirePermission("registrations.update"), handlers.VClaimUpdateSEP)
			vclaim.DELETE("/sep/:noSEP", middleware.RequirePermission("registrations.update"), handlers.VClaimDeleteSEP)

			// SEP Options (untuk dropdown/select)
			vclaim.GET("/sep/options", handlers.VClaimGetSEPOptions)

			// SEP Local (dari database SIMRS)
			vclaim.GET("/sep/visit/:visitId", handlers.GetSEPByVisit)
			vclaim.GET("/sep/registration/:registrationId", handlers.GetSEPByRegistration)
			vclaim.GET("/sep/list", handlers.GetSEPList)
			vclaim.PATCH("/sep/:noSEP/visit", middleware.RequirePermission("registrations.update"), handlers.UpdateSEPVisitID)
			vclaim.DELETE("/sep/:noSEP/local", middleware.RequirePermission("registrations.update"), handlers.DeleteSEPLocal)

			// SPRI (Surat Perintah Rawat Inap)
			vclaim.POST("/spri", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), handlers.VClaimCreateSPRI)
			vclaim.POST("/spri/import", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), handlers.VClaimImportSPRI)
			vclaim.POST("/spri/local", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), handlers.CreateLocalSPRI)
			vclaim.GET("/spri/poli", handlers.VClaimSearchPoliSPRI)
			vclaim.GET("/spri/dokter", handlers.VClaimSearchDokterSPRI)
			vclaim.GET("/spri/list", handlers.GetSPRIList)
			vclaim.GET("/spri/visit/:visitId", handlers.GetSPRIByVisit)
			vclaim.GET("/spri/registration/:registrationId", handlers.GetSPRIByRegistration)
			vclaim.PUT("/spri/visit/:visitId/cancel", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), handlers.CancelSPRIByVisit)
			vclaim.PUT("/spri/registration/:registrationId/cancel", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), handlers.CancelSPRIByRegistration)
			vclaim.DELETE("/spri/:noSPRI", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), handlers.VClaimDeleteSPRI)
			vclaim.PUT("/spri/:noSPRI", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), handlers.VClaimUpdateSPRI)

			// Surat Kontrol (SKDP Rawat Jalan)
			vclaim.POST("/surat-kontrol", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), handlers.VClaimCreateSuratKontrol)
			vclaim.POST("/surat-kontrol/local", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), handlers.CreateLocalSuratKontrol)
			vclaim.DELETE("/surat-kontrol/:noSuratKontrol", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), handlers.VClaimDeleteSuratKontrol)
			vclaim.DELETE("/surat-kontrol/:noSuratKontrol/local", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), handlers.DeleteSuratKontrolLocal)
			vclaim.PUT("/surat-kontrol/:noSuratKontrol", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), handlers.VClaimUpdateSuratKontrol)
			vclaim.GET("/surat-kontrol/poli", handlers.VClaimSearchPoliSuratKontrol)
			vclaim.GET("/surat-kontrol/dokter", handlers.VClaimSearchDokterSuratKontrol)
			vclaim.GET("/surat-kontrol/prb-options", handlers.VClaimGetPRBOptions)
			vclaim.GET("/surat-kontrol/visit/:visitId", handlers.GetSuratKontrolByVisit)
			vclaim.GET("/surat-kontrol/registration/:registrationId", handlers.GetSuratKontrolByRegistration)
			vclaim.GET("/surat-kontrol/list", handlers.GetSuratKontrolList)
			vclaim.GET("/surat-kontrol/local/:noSuratKontrol", handlers.GetSuratKontrolLocal) // Get from local DB with SEP asal

			// Rencana Kontrol / SKDP
			vclaim.GET("/rencana-kontrol/sep/:noSEP", handlers.VClaimGetRencanaKontrolBySEP)
			vclaim.GET("/rencana-kontrol/peserta/:noKartu", handlers.VClaimGetListRencanaKontrol)
			vclaim.GET("/rencana-kontrol/list", handlers.VClaimGetListRencanaKontrolByTanggal)
			vclaim.GET("/rencana-kontrol/spesialistik", handlers.VClaimGetListSpesialistikRencanaKontrol)
			vclaim.GET("/rencana-kontrol/jadwal-dokter", handlers.VClaimGetJadwalPraktekDokterRencanaKontrol)

			// Monitoring VClaim
			vclaim.GET("/monitoring/kunjungan", handlers.VClaimMonitoringKunjungan)
			vclaim.GET("/monitoring/klaim", handlers.VClaimMonitoringKlaim)
			vclaim.GET("/monitoring/histori-pelayanan/:noKartu", handlers.VClaimMonitoringHistoriPelayanan)
			vclaim.GET("/monitoring/jasa-raharja", handlers.VClaimMonitoringJasaRaharja)

			// PRB & LPK
			vclaim.GET("/prb/detail/:noSRB/:noSEP", handlers.VClaimGetPRBByNoSRB)
			vclaim.GET("/prb/tanggal", handlers.VClaimGetPRBByTanggal)
			vclaim.GET("/prb/potensi", handlers.VClaimGetRekapPotensiPRB)
			vclaim.GET("/lpk", handlers.VClaimGetLPK)

			// Check-In Kontrol (Surat Kontrol + SEP Kontrol)
			vclaim.GET("/surat-kontrol/detail/:noSuratKontrol", handlers.VClaimGetSuratKontrolDetail)
			vclaim.GET("/surat-kontrol/cari/:noKartu", handlers.VClaimCariSuratKontrolByNoKartu)
			vclaim.POST("/sep/kontrol", middleware.RequirePermission("registrations.update"), handlers.VClaimInsertSEPKontrol)

			// Persetujuan / Approval SEP (untuk SEP backdate atau fingerprint)
			vclaim.GET("/sep/persetujuan", handlers.VClaimGetListPersetujuanSEP)

			// Referensi VClaim
			vclaim.GET("/referensi/poli", handlers.VClaimGetReferensiPoli)
			vclaim.GET("/referensi/diagnosa", handlers.VClaimGetReferensiDiagnosa)
			vclaim.GET("/referensi/faskes", handlers.VClaimGetReferensiFaskes)
			vclaim.GET("/referensi/dokter-dpjp", handlers.VClaimGetReferensiDokterDPJP)
			vclaim.GET("/referensi/propinsi", handlers.VClaimGetReferensiPropinsi)
			vclaim.GET("/referensi/kabupaten/:kdPropinsi", handlers.VClaimGetReferensiKabupaten)
			vclaim.GET("/referensi/kecamatan/:kdKabupaten", handlers.VClaimGetReferensiKecamatan)
			vclaim.GET("/referensi/diagnosa-prb", handlers.VClaimGetReferensiDiagnosaPRB)
			vclaim.GET("/referensi/obat-prb", handlers.VClaimGetReferensiObatPRB)
			vclaim.GET("/referensi/procedure", handlers.VClaimGetReferensiProcedure)
			vclaim.GET("/referensi/kelas-rawat", handlers.VClaimGetReferensiKelasRawat)
			vclaim.GET("/referensi/dokter", handlers.VClaimGetReferensiDokter)
			vclaim.GET("/referensi/spesialistik", handlers.VClaimGetReferensiSpesialistik)
			vclaim.GET("/referensi/ruang-rawat", handlers.VClaimGetReferensiRuangRawat)
			vclaim.GET("/referensi/cara-keluar", handlers.VClaimGetReferensiCaraKeluar)
			vclaim.GET("/referensi/pasca-pulang", handlers.VClaimGetReferensiPascaPulang)
		}

		// ==================== I-CARE ====================
		icare := bpjs.Group("/icare")
		icare.Use(middleware.RequirePermission("registrations.view"))
		{
			icare.POST("/validate/:visitId", handlers.ICareValidate)
			icare.POST("/validate-manual", handlers.ICareValidateManual)
		}

		fingerprint := bpjs.Group("/fingerprint")
		fingerprint.Use(middleware.RequirePermission("integrations.manage"))
		{
			fingerprint.POST("/launch", handlers.LaunchBPJSFingerprintApp)
			fingerprint.GET("/tray-exe", handlers.DownloadBPJSFingerprintTrayApp)
			fingerprint.GET("/relay/status", handlers.GetBPJSFingerprintRelayStatus)
		}

		// ==================== APOTEK ONLINE ====================
		apotek := bpjs.Group("/apotek")
		apotek.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.tools.view"))
		{
			apotek.GET("/referensi/dpho", handlers.ApotekGetReferensiDPHO)
			apotek.GET("/referensi/poli/:parameter", handlers.ApotekGetReferensiPoli)
			apotek.GET("/referensi/ppk/:jenisFaskes/:namaFaskes", handlers.ApotekGetFasilitasKesehatan)
			apotek.GET("/referensi/settingppk/:kodeApotek", handlers.ApotekGetSettingApotek)
			apotek.GET("/referensi/spesialistik", handlers.ApotekGetSpesialistik)
			apotek.GET("/referensi/obat", handlers.ApotekGetReferensiObat)
			apotek.GET("/referensi/obat/:kodeJenisObat/:tglResep/:filter", handlers.ApotekGetReferensiObat)

			apotek.POST("/obat/non-racikan", middleware.RequirePermission("integrations.manage"), handlers.ApotekInsertObatNonRacikan)
			apotek.POST("/obat/racikan", middleware.RequirePermission("integrations.manage"), handlers.ApotekInsertObatRacikan)
			apotek.POST("/obat/stok", middleware.RequirePermission("integrations.manage"), handlers.ApotekUpdateStokObat)
			apotek.DELETE("/pelayanan/obat", middleware.RequirePermission("integrations.manage"), handlers.ApotekHapusPelayananObat)

			apotek.GET("/obat/daftar/:noKunjungan", handlers.ApotekGetDaftarPelayananObat)
			apotek.GET("/riwayat/:tglAwal/:tglAkhir/:noKartu", handlers.ApotekGetRiwayatPelayananObat)

			apotek.POST("/resep/simpan", middleware.RequirePermission("integrations.manage"), handlers.ApotekSimpanResep)
			apotek.DELETE("/resep", middleware.RequirePermission("integrations.manage"), handlers.ApotekHapusResep)
			apotek.POST("/resep/daftar", handlers.ApotekDaftarResep)

			apotek.GET("/sep/:noSEP", handlers.ApotekCariKunjunganBySEP)
			apotek.GET("/monitoring/klaim/:bulan/:tahun/:jenisObat/:status", handlers.ApotekGetDataKlaim)
			apotek.GET("/prb/rekap/:tahun/:bulan", handlers.ApotekGetRekapPesertaPRB)
		}

		// ==================== APLICARE ====================
		aplicare := bpjs.Group("/aplicare")
		aplicare.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.aplicare.view", "rooms.view", "rooms.update"))
		{
			aplicare.GET("/ref-kelas", handlers.AplicareGetRefKelas)
			aplicare.GET("/bed", handlers.AplicareReadBed)
			aplicare.GET("/rooms", handlers.AplicareGetRooms)
			aplicare.POST("/bed/create", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), handlers.AplicareCreateRoom)
			aplicare.POST("/bed/update", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), handlers.AplicareUpdateRoom)
			aplicare.POST("/bed/delete", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), handlers.AplicareDeleteRoom)
			aplicare.POST("/link", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), handlers.AplicareLinkRoom)
			aplicare.POST("/unlink", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), handlers.AplicareUnlinkRoom)
		}
	}
}

// SetupBPJSWebhookRoutes configures webhook endpoints that BPJS calls to RS
// These are PUBLIC endpoints with BPJS token authentication (not SIMRS auth)
// Exposed on both /bpjs-webhook and /api/bpjs-webhook so requests through frontend reverse proxies work directly.
func SetupBPJSWebhookRoutes(router *gin.Engine) {
	registerBPJSWebhookGroup(router, "/bpjs-webhook")
	registerBPJSWebhookGroup(router, "/api/bpjs-webhook")
	registerBPJSLegacyWebhookGroup(router, "/webservice/registrasionline/bpjs")
	registerBPJSLegacyWebhookGroup(router, "/api/webservice/registrasionline/bpjs")
}

// registerBPJSLegacyWebhookGroup exposes exact URL paths registered/whitelisted in BPJS
// (e.g. kumuhammadiyahkedungadem.com/webservice/registrasionline/bpjs/* proxied to SIMRS).
func registerBPJSLegacyWebhookGroup(router *gin.Engine, basePath string) {
	legacy := router.Group(basePath)
	{
		legacy.GET("/getToken", handlers.BPJSWebhookGetToken)

		protected := legacy.Group("")
		protected.Use(handlers.ValidateBPJSWebhookToken())
		{
			protected.POST("/createAntrian", handlers.BPJSWebhookAmbilAntrean)
			protected.POST("/getStatusAntrian", handlers.BPJSWebhookStatusAntrean)
			protected.POST("/getSisaAntrian", handlers.BPJSWebhookSisaAntrean)
			protected.POST("/setBatalAntrian", handlers.BPJSWebhookBatalAntrean)
			protected.POST("/checkInAntrian", handlers.BPJSWebhookCheckIn)
			protected.POST("/createPasien", handlers.BPJSWebhookPasienBaru)
			protected.POST("/ambilAntreanFarmasi", handlers.BPJSWebhookAmbilAntreanFarmasi)
			protected.POST("/getStatusAntreanFarmasi", handlers.BPJSWebhookStatusAntreanFarmasi)
		}
	}
}

func registerBPJSWebhookGroup(router *gin.Engine, basePath string) {
	// BPJS Webhook endpoints - these are called BY BPJS to our system
	// Authentication is via x-username and x-password headers
	webhook := router.Group(basePath)
	{
		// Token generation (BPJS calls this first to get token)
		webhook.GET("/token", handlers.BPJSWebhookGetToken)

		// Antrean endpoints (authenticated with token)
		antrean := webhook.Group("/antrean")
		antrean.Use(handlers.ValidateBPJSWebhookToken())
		{
			antrean.POST("/status", handlers.BPJSWebhookStatusAntrean)
			antrean.POST("/ambil", handlers.BPJSWebhookAmbilAntrean)
			antrean.POST("/sisa", handlers.BPJSWebhookSisaAntrean)
			antrean.POST("/batal", handlers.BPJSWebhookBatalAntrean)
			antrean.POST("/checkin", handlers.BPJSWebhookCheckIn)
			antrean.POST("/pasien-baru", handlers.BPJSWebhookPasienBaru)
		}

		// Jadwal Operasi endpoints
		operasi := webhook.Group("/operasi")
		operasi.Use(handlers.ValidateBPJSWebhookToken())
		{
			operasi.POST("/rs", handlers.BPJSWebhookJadwalOperasiRS)
			operasi.POST("/pasien", handlers.BPJSWebhookJadwalOperasiPasien)
		}

		// Farmasi endpoints
		farmasi := webhook.Group("/farmasi")
		farmasi.Use(handlers.ValidateBPJSWebhookToken())
		{
			farmasi.POST("/antrean", handlers.BPJSWebhookAmbilAntreanFarmasi)
			farmasi.POST("/status", handlers.BPJSWebhookStatusAntreanFarmasi)
		}
	}
}
