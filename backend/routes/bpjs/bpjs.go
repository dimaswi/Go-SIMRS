package bpjs

import (
	bpjsHandlers "starter/backend/handlers/bpjs"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupBPJSRoutes configures all BPJS-related routes
func SetupBPJSRoutes(api *gin.RouterGroup) {
	// Token-authenticated long-poll relay for Windows Tray App client
	api.GET("/bpjs/fingerprint/relay/poll", bpjsHandlers.PollBPJSFingerprintRelay)

	bpjs := api.Group("/bpjs")
	{
		// Protected routes - require authentication
		bpjs.Use(middleware.AuthMiddleware())

		// Config routes (admin / config / tools)
		config := bpjs.Group("/config")
		config.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.tools.view"))
		{
			config.GET("", bpjsHandlers.GetBPJSConfig)
			config.PUT("", middleware.RequirePermission("integrations.manage"), bpjsHandlers.UpdateBPJSConfig)
			config.POST("/init", middleware.RequirePermission("integrations.manage"), bpjsHandlers.InitBPJSConfig)
		}

		// Test connection
		bpjs.GET("/test-connection", middleware.RequireAnyPermission("integrations.view", "bpjs.tools.view", "bpjs.api_tester.view"), bpjsHandlers.TestBPJSConnection)

		// API Tester (like Postman)
		bpjs.POST("/api-test", middleware.RequireAnyPermission("integrations.view", "bpjs.api_tester.view"), bpjsHandlers.BPJSAPITester)

		referensi := bpjs.Group("/referensi")
		referensi.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.tools.view", "bpjs.queue.view", "rooms.update", "rooms.view"))
		{
			referensi.GET("/poli", bpjsHandlers.GetBPJSReferensiPoli)
			referensi.GET("/dokter", bpjsHandlers.GetBPJSReferensiDokter)
			referensi.GET("/jadwal-dokter", bpjsHandlers.GetBPJSJadwalDokter)
			referensi.POST("/jadwal-dokter", bpjsHandlers.UpdateBPJSJadwalDokter)
		}

		// Sync logs
		logs := bpjs.Group("/logs")
		logs.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.logs.view"))
		{
			logs.GET("", bpjsHandlers.GetBPJSSyncLogs)
			logs.GET("/stats", bpjsHandlers.GetBPJSSyncStats)
		}

		// Poli & Doctor mapping (GET open for authenticated selects/lookups)
		mapping := bpjs.Group("/mapping")
		{
			// Poli mapping
			mapping.GET("/poli", bpjsHandlers.GetBPJSPoliMappings)
			mapping.POST("/poli", middleware.RequirePermission("integrations.manage"), bpjsHandlers.CreateBPJSPoliMapping)
			mapping.PUT("/poli/:id", middleware.RequirePermission("integrations.manage"), bpjsHandlers.UpdateBPJSPoliMapping)
			mapping.DELETE("/poli/:id", middleware.RequirePermission("integrations.manage"), bpjsHandlers.DeleteBPJSPoliMapping)

			// Doctor mapping
			mapping.GET("/dokter", bpjsHandlers.GetBPJSDoctorMappings)
			mapping.POST("/dokter", middleware.RequirePermission("integrations.manage"), bpjsHandlers.CreateBPJSDoctorMapping)
			mapping.PUT("/dokter/:id", middleware.RequirePermission("integrations.manage"), bpjsHandlers.UpdateBPJSDoctorMapping)
			mapping.DELETE("/dokter/:id", middleware.RequirePermission("integrations.manage"), bpjsHandlers.DeleteBPJSDoctorMapping)
			mapping.POST("/dokter/sync", middleware.RequirePermission("integrations.manage"), bpjsHandlers.SyncBPJSDoctorFromReferensi)
		}

		// BPJS Queue management (antrian MJKN)
		queue := bpjs.Group("/queue")
		queue.Use(middleware.RequireAnyPermission("registrations.view", "bpjs.queue.view"))
		{
			queue.GET("", bpjsHandlers.GetBPJSQueues)
			queue.GET("/registration/:id", bpjsHandlers.GetBPJSQueueByRegistration)
			queue.GET("/visit/:id", bpjsHandlers.GetBPJSQueueByVisit)
			queue.POST("/:id/checkin", middleware.RequirePermission("registrations.update"), bpjsHandlers.ActivateBPJSQueueCheckin)
			queue.POST("/:id/send-task", middleware.RequirePermission("registrations.update"), bpjsHandlers.SendBPJSTaskManual)
			queue.POST("/:id/retry-add", middleware.RequirePermission("registrations.update"), bpjsHandlers.RetryAddAntrean)
			queue.POST("/:id/cancel", middleware.RequirePermission("registrations.delete"), bpjsHandlers.CancelBPJSQueue)
		}

		// Antrian Online (direct BPJS Antrian API calls)
		antrean := bpjs.Group("/antrean")
		antrean.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.queue.view", "bpjs.tools.view"))
		{
			antrean.GET("/pendaftaran/:tanggal", bpjsHandlers.GetBPJSPendaftaranAntrean)
			antrean.GET("/pendaftaran-aktif", bpjsHandlers.GetBPJSPendaftaranAktif)
			antrean.GET("/pendaftaran-detail/:kodebooking", bpjsHandlers.GetBPJSPendaftaranByKodeBooking)
			antrean.POST("/add", bpjsHandlers.AntreanAddManual)
			antrean.POST("/farmasi/add", bpjsHandlers.AntreanFarmasiAdd)
			antrean.POST("/updatewaktu", bpjsHandlers.AntreanUpdateWaktuDirect)
			antrean.POST("/getlisttask", bpjsHandlers.GetBPJSListTask)
			antrean.POST("/batal", middleware.RequirePermission("registrations.delete"), bpjsHandlers.BatalAntreanOnline)
			antrean.GET("/dashboard/tanggal/:tanggal/:waktu", bpjsHandlers.GetBPJSDashboardTanggal)
			antrean.GET("/dashboard/bulan/:bulan/:tahun/:waktu", bpjsHandlers.GetBPJSDashboardBulan)
		}

		// ==================== VCLAIM ====================
		// Peserta & Rujukan lookup (accessible from patient detail/forms as well as registrations and BPJS monitoring)
		vclaimPeserta := bpjs.Group("/vclaim/peserta")
		vclaimPeserta.Use(middleware.RequireAnyPermission("registrations.view", "patients.view", "patients.create", "patients.update", "bpjs.tools.view", "bpjs.sep.view", "bpjs.spri.view", "bpjs.kontrol.view", "bpjs.rujukan.view"))
		{
			vclaimPeserta.GET("/nokartu/:noKartu", bpjsHandlers.VClaimGetPesertaByNoKartu)
			vclaimPeserta.GET("/nik/:nik", bpjsHandlers.VClaimGetPesertaByNIK)
		}

		vclaimRujukanRead := bpjs.Group("/vclaim/rujukan")
		vclaimRujukanRead.Use(middleware.RequireAnyPermission("registrations.view", "patients.view", "patients.create", "patients.update", "bpjs.tools.view", "bpjs.rujukan.view", "bpjs.sep.view"))
		{
			vclaimRujukanRead.GET("/nomor/:noRujukan", bpjsHandlers.VClaimGetRujukanByNomor)
			vclaimRujukanRead.GET("/peserta/:noKartu", bpjsHandlers.VClaimGetRujukanByPeserta)
			vclaimRujukanRead.GET("/jumlah-sep", bpjsHandlers.VClaimGetRujukanJumlahSEP)
			vclaimRujukanRead.GET("/keluar", bpjsHandlers.VClaimGetListRujukanKeluar)
			vclaimRujukanRead.GET("/keluar/:noRujukan", bpjsHandlers.VClaimGetRujukanKeluarByNomor)
		}

		vclaimFingerprint := bpjs.Group("/vclaim/fingerprint")
		vclaimFingerprint.Use(middleware.RequireAnyPermission("registrations.view", "patients.view", "patients.create", "patients.update", "bpjs.tools.view"))
		{
			vclaimFingerprint.GET("/peserta/:noKartu", bpjsHandlers.VClaimGetFingerPrint)
			vclaimFingerprint.GET("/list", bpjsHandlers.VClaimGetListFingerPrint)
			vclaimFingerprint.GET("/random-question/:noKartu", bpjsHandlers.VClaimGetFingerPrintRandomQuestion)
			vclaimFingerprint.POST("/random-answer", bpjsHandlers.VClaimPostFingerPrintRandomAnswer)
		}

		vclaim := bpjs.Group("/vclaim")
		vclaim.Use(middleware.RequireAnyPermission("registrations.view", "medical_records.view", "bpjs.tools.view", "bpjs.sep.view", "bpjs.spri.view", "bpjs.kontrol.view", "bpjs.rujukan.view"))
		{
			// Rujukan
			vclaim.GET("/rujukan/list", bpjsHandlers.GetRujukanList)
			vclaim.GET("/rujukan/visit/:visitId", bpjsHandlers.VClaimGetRujukanByVisit)
			vclaim.POST("/rujukan/v1", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), bpjsHandlers.VClaimCreateRujukanV1)
			vclaim.PUT("/rujukan/v1/:noRujukan", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), bpjsHandlers.VClaimUpdateRujukanV1)
			vclaim.POST("/rujukan/v2", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), bpjsHandlers.VClaimCreateRujukanV2)
			vclaim.PUT("/rujukan/v2/:noRujukan", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), bpjsHandlers.VClaimUpdateRujukanV2)
			vclaim.DELETE("/rujukan/:noRujukan", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), bpjsHandlers.VClaimDeleteRujukan)
			vclaim.POST("/rujukan/khusus", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), bpjsHandlers.VClaimInsertRujukanKhusus)
			vclaim.DELETE("/rujukan/khusus", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), bpjsHandlers.VClaimDeleteRujukanKhusus)
			vclaim.GET("/rujukan/spesialistik", bpjsHandlers.VClaimGetRujukanSpesialistik)
			vclaim.GET("/rujukan/sarana", bpjsHandlers.VClaimGetRujukanSarana)
			vclaim.GET("/rujukan/khusus", bpjsHandlers.VClaimGetListRujukanKhusus)
			vclaim.GET("/rujukan/last-sep/:noRujukan", bpjsHandlers.VClaimGetRujukanLastSEP)

			// SEP
			vclaim.POST("/sep", middleware.RequirePermission("registrations.create"), bpjsHandlers.VClaimCreateSEP)
			vclaim.POST("/sep/import", middleware.RequirePermission("registrations.create"), bpjsHandlers.VClaimImportSEP)
			vclaim.POST("/sep/approval", middleware.RequirePermission("registrations.update"), bpjsHandlers.VClaimApprovalSEP)   // Approval SEP backdate/finger print
			vclaim.POST("/sep/pengajuan", middleware.RequirePermission("registrations.update"), bpjsHandlers.VClaimPengajuanSEP) // Pengajuan SEP backdate/finger print
			vclaim.GET("/sep/:noSEP", bpjsHandlers.VClaimGetSEP)
			vclaim.GET("/sep/cbg/:noSEP", bpjsHandlers.VClaimGetSEPCBG)
			vclaim.GET("/sep/internal/:noSEP", bpjsHandlers.VClaimGetSEPInternal)
			vclaim.DELETE("/sep/internal", middleware.RequirePermission("registrations.delete"), bpjsHandlers.VClaimDeleteSEPInternal)
			vclaim.GET("/sep/update-tgl-pulang", bpjsHandlers.VClaimGetListUpdateTglPulangSEP)
			vclaim.PUT("/sep/update-tgl-pulang", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), bpjsHandlers.VClaimUpdateTglPulangSEP2)
			vclaim.GET("/sep/suplesi-jr/:noKartu", bpjsHandlers.VClaimGetSuplesiJasaRaharja)
			vclaim.GET("/sep/kll-induk/:noKartu", bpjsHandlers.VClaimGetKLLInduk)
			vclaim.PUT("/sep/:noSEP", middleware.RequirePermission("registrations.update"), bpjsHandlers.VClaimUpdateSEP)
			vclaim.DELETE("/sep/:noSEP", middleware.RequirePermission("registrations.update"), bpjsHandlers.VClaimDeleteSEP)

			// SEP Options (untuk dropdown/select)
			vclaim.GET("/sep/options", bpjsHandlers.VClaimGetSEPOptions)

			// SEP Local (dari database SIMRS)
			vclaim.GET("/sep/visit/:visitId", bpjsHandlers.GetSEPByVisit)
			vclaim.GET("/sep/registration/:registrationId", bpjsHandlers.GetSEPByRegistration)
			vclaim.GET("/sep/list", bpjsHandlers.GetSEPList)
			vclaim.PATCH("/sep/:noSEP/visit", middleware.RequirePermission("registrations.update"), bpjsHandlers.UpdateSEPVisitID)
			vclaim.DELETE("/sep/:noSEP/local", middleware.RequirePermission("registrations.update"), bpjsHandlers.DeleteSEPLocal)

			// SPRI (Surat Perintah Rawat Inap)
			vclaim.POST("/spri", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), bpjsHandlers.VClaimCreateSPRI)
			vclaim.POST("/spri/import", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), bpjsHandlers.VClaimImportSPRI)
			vclaim.POST("/spri/local", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), bpjsHandlers.CreateLocalSPRI)
			vclaim.GET("/spri/poli", bpjsHandlers.VClaimSearchPoliSPRI)
			vclaim.GET("/spri/dokter", bpjsHandlers.VClaimSearchDokterSPRI)
			vclaim.GET("/spri/list", bpjsHandlers.GetSPRIList)
			vclaim.GET("/spri/visit/:visitId", bpjsHandlers.GetSPRIByVisit)
			vclaim.GET("/spri/registration/:registrationId", bpjsHandlers.GetSPRIByRegistration)
			vclaim.PUT("/spri/visit/:visitId/cancel", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), bpjsHandlers.CancelSPRIByVisit)
			vclaim.PUT("/spri/registration/:registrationId/cancel", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), bpjsHandlers.CancelSPRIByRegistration)
			vclaim.DELETE("/spri/:noSPRI", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), bpjsHandlers.VClaimDeleteSPRI)
			vclaim.PUT("/spri/:noSPRI", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), bpjsHandlers.VClaimUpdateSPRI)

			// Surat Kontrol (SKDP Rawat Jalan)
			vclaim.POST("/surat-kontrol", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), bpjsHandlers.VClaimCreateSuratKontrol)
			vclaim.POST("/surat-kontrol/local", middleware.RequireAnyPermission("registrations.create", "medical_records.disposition"), bpjsHandlers.CreateLocalSuratKontrol)
			vclaim.DELETE("/surat-kontrol/:noSuratKontrol", middleware.RequireAnyPermission("registrations.delete", "medical_records.disposition"), bpjsHandlers.VClaimDeleteSuratKontrol)
			vclaim.DELETE("/surat-kontrol/:noSuratKontrol/local", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), bpjsHandlers.DeleteSuratKontrolLocal)
			vclaim.PUT("/surat-kontrol/:noSuratKontrol", middleware.RequireAnyPermission("registrations.update", "medical_records.disposition"), bpjsHandlers.VClaimUpdateSuratKontrol)
			vclaim.GET("/surat-kontrol/poli", bpjsHandlers.VClaimSearchPoliSuratKontrol)
			vclaim.GET("/surat-kontrol/dokter", bpjsHandlers.VClaimSearchDokterSuratKontrol)
			vclaim.GET("/surat-kontrol/prb-options", bpjsHandlers.VClaimGetPRBOptions)
			vclaim.GET("/surat-kontrol/visit/:visitId", bpjsHandlers.GetSuratKontrolByVisit)
			vclaim.GET("/surat-kontrol/registration/:registrationId", bpjsHandlers.GetSuratKontrolByRegistration)
			vclaim.GET("/surat-kontrol/list", bpjsHandlers.GetSuratKontrolList)
			vclaim.GET("/surat-kontrol/local/:noSuratKontrol", bpjsHandlers.GetSuratKontrolLocal) // Get from local DB with SEP asal

			// Rencana Kontrol / SKDP
			vclaim.GET("/rencana-kontrol/sep/:noSEP", bpjsHandlers.VClaimGetRencanaKontrolBySEP)
			vclaim.GET("/rencana-kontrol/peserta/:noKartu", bpjsHandlers.VClaimGetListRencanaKontrol)
			vclaim.GET("/rencana-kontrol/list", bpjsHandlers.VClaimGetListRencanaKontrolByTanggal)
			vclaim.GET("/rencana-kontrol/spesialistik", bpjsHandlers.VClaimGetListSpesialistikRencanaKontrol)
			vclaim.GET("/rencana-kontrol/jadwal-dokter", bpjsHandlers.VClaimGetJadwalPraktekDokterRencanaKontrol)

			// Monitoring VClaim
			vclaim.GET("/monitoring/kunjungan", bpjsHandlers.VClaimMonitoringKunjungan)
			vclaim.GET("/monitoring/klaim", bpjsHandlers.VClaimMonitoringKlaim)
			vclaim.GET("/monitoring/histori-pelayanan/:noKartu", bpjsHandlers.VClaimMonitoringHistoriPelayanan)
			vclaim.GET("/monitoring/jasa-raharja", bpjsHandlers.VClaimMonitoringJasaRaharja)

			// PRB & LPK
			vclaim.GET("/prb/detail/:noSRB/:noSEP", bpjsHandlers.VClaimGetPRBByNoSRB)
			vclaim.GET("/prb/tanggal", bpjsHandlers.VClaimGetPRBByTanggal)
			vclaim.GET("/prb/potensi", bpjsHandlers.VClaimGetRekapPotensiPRB)
			vclaim.GET("/lpk", bpjsHandlers.VClaimGetLPK)

			// Check-In Kontrol (Surat Kontrol + SEP Kontrol)
			vclaim.GET("/surat-kontrol/detail/:noSuratKontrol", bpjsHandlers.VClaimGetSuratKontrolDetail)
			vclaim.GET("/surat-kontrol/cari/:noKartu", bpjsHandlers.VClaimCariSuratKontrolByNoKartu)
			vclaim.POST("/sep/kontrol", middleware.RequirePermission("registrations.update"), bpjsHandlers.VClaimInsertSEPKontrol)

			// Persetujuan / Approval SEP (untuk SEP backdate atau fingerprint)
			vclaim.GET("/sep/persetujuan", bpjsHandlers.VClaimGetListPersetujuanSEP)

			// Referensi VClaim
			vclaim.GET("/referensi/poli", bpjsHandlers.VClaimGetReferensiPoli)
			vclaim.GET("/referensi/diagnosa", bpjsHandlers.VClaimGetReferensiDiagnosa)
			vclaim.GET("/referensi/faskes", bpjsHandlers.VClaimGetReferensiFaskes)
			vclaim.GET("/referensi/dokter-dpjp", bpjsHandlers.VClaimGetReferensiDokterDPJP)
			vclaim.GET("/referensi/propinsi", bpjsHandlers.VClaimGetReferensiPropinsi)
			vclaim.GET("/referensi/kabupaten/:kdPropinsi", bpjsHandlers.VClaimGetReferensiKabupaten)
			vclaim.GET("/referensi/kecamatan/:kdKabupaten", bpjsHandlers.VClaimGetReferensiKecamatan)
			vclaim.GET("/referensi/diagnosa-prb", bpjsHandlers.VClaimGetReferensiDiagnosaPRB)
			vclaim.GET("/referensi/obat-prb", bpjsHandlers.VClaimGetReferensiObatPRB)
			vclaim.GET("/referensi/procedure", bpjsHandlers.VClaimGetReferensiProcedure)
			vclaim.GET("/referensi/kelas-rawat", bpjsHandlers.VClaimGetReferensiKelasRawat)
			vclaim.GET("/referensi/dokter", bpjsHandlers.VClaimGetReferensiDokter)
			vclaim.GET("/referensi/spesialistik", bpjsHandlers.VClaimGetReferensiSpesialistik)
			vclaim.GET("/referensi/ruang-rawat", bpjsHandlers.VClaimGetReferensiRuangRawat)
			vclaim.GET("/referensi/cara-keluar", bpjsHandlers.VClaimGetReferensiCaraKeluar)
			vclaim.GET("/referensi/pasca-pulang", bpjsHandlers.VClaimGetReferensiPascaPulang)
		}

		// ==================== I-CARE ====================
		icare := bpjs.Group("/icare")
		icare.Use(middleware.RequirePermission("registrations.view"))
		{
			icare.POST("/validate/:visitId", bpjsHandlers.ICareValidate)
			icare.POST("/validate-manual", bpjsHandlers.ICareValidateManual)
		}

		fingerprint := bpjs.Group("/fingerprint")
		fingerprint.Use(middleware.RequirePermission("integrations.manage"))
		{
			fingerprint.POST("/launch", bpjsHandlers.LaunchBPJSFingerprintApp)
			fingerprint.GET("/tray-exe", bpjsHandlers.DownloadBPJSFingerprintTrayApp)
			fingerprint.GET("/relay/status", bpjsHandlers.GetBPJSFingerprintRelayStatus)
		}

		// ==================== APOTEK ONLINE ====================
		apotek := bpjs.Group("/apotek")
		apotek.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.tools.view"))
		{
			apotek.GET("/referensi/dpho", bpjsHandlers.ApotekGetReferensiDPHO)
			apotek.GET("/referensi/poli/:parameter", bpjsHandlers.ApotekGetReferensiPoli)
			apotek.GET("/referensi/ppk/:jenisFaskes/:namaFaskes", bpjsHandlers.ApotekGetFasilitasKesehatan)
			apotek.GET("/referensi/settingppk/:kodeApotek", bpjsHandlers.ApotekGetSettingApotek)
			apotek.GET("/referensi/spesialistik", bpjsHandlers.ApotekGetSpesialistik)
			apotek.GET("/referensi/obat", bpjsHandlers.ApotekGetReferensiObat)
			apotek.GET("/referensi/obat/:kodeJenisObat/:tglResep/:filter", bpjsHandlers.ApotekGetReferensiObat)

			apotek.POST("/obat/non-racikan", middleware.RequirePermission("integrations.manage"), bpjsHandlers.ApotekInsertObatNonRacikan)
			apotek.POST("/obat/racikan", middleware.RequirePermission("integrations.manage"), bpjsHandlers.ApotekInsertObatRacikan)
			apotek.POST("/obat/stok", middleware.RequirePermission("integrations.manage"), bpjsHandlers.ApotekUpdateStokObat)
			apotek.DELETE("/pelayanan/obat", middleware.RequirePermission("integrations.manage"), bpjsHandlers.ApotekHapusPelayananObat)

			apotek.GET("/obat/daftar/:noKunjungan", bpjsHandlers.ApotekGetDaftarPelayananObat)
			apotek.GET("/riwayat/:tglAwal/:tglAkhir/:noKartu", bpjsHandlers.ApotekGetRiwayatPelayananObat)

			apotek.POST("/resep/simpan", middleware.RequirePermission("integrations.manage"), bpjsHandlers.ApotekSimpanResep)
			apotek.DELETE("/resep", middleware.RequirePermission("integrations.manage"), bpjsHandlers.ApotekHapusResep)
			apotek.POST("/resep/daftar", bpjsHandlers.ApotekDaftarResep)

			apotek.GET("/sep/:noSEP", bpjsHandlers.ApotekCariKunjunganBySEP)
			apotek.GET("/monitoring/klaim/:bulan/:tahun/:jenisObat/:status", bpjsHandlers.ApotekGetDataKlaim)
			apotek.GET("/prb/rekap/:tahun/:bulan", bpjsHandlers.ApotekGetRekapPesertaPRB)
		}

		// ==================== APLICARE ====================
		aplicare := bpjs.Group("/aplicare")
		aplicare.Use(middleware.RequireAnyPermission("integrations.view", "bpjs.aplicare.view", "rooms.view", "rooms.update"))
		{
			aplicare.GET("/ref-kelas", bpjsHandlers.AplicareGetRefKelas)
			aplicare.GET("/bed", bpjsHandlers.AplicareReadBed)
			aplicare.GET("/rooms", bpjsHandlers.AplicareGetRooms)
			aplicare.POST("/bed/create", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), bpjsHandlers.AplicareCreateRoom)
			aplicare.POST("/bed/update", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), bpjsHandlers.AplicareUpdateRoom)
			aplicare.POST("/bed/delete", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), bpjsHandlers.AplicareDeleteRoom)
			aplicare.POST("/link", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), bpjsHandlers.AplicareLinkRoom)
			aplicare.POST("/unlink", middleware.RequireAnyPermission("integrations.manage", "rooms.update"), bpjsHandlers.AplicareUnlinkRoom)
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
		legacy.GET("/getToken", bpjsHandlers.BPJSWebhookGetToken)

		protected := legacy.Group("")
		protected.Use(bpjsHandlers.ValidateBPJSWebhookToken())
		{
			protected.POST("/createAntrian", bpjsHandlers.BPJSWebhookAmbilAntrean)
			protected.POST("/getStatusAntrian", bpjsHandlers.BPJSWebhookStatusAntrean)
			protected.POST("/getSisaAntrian", bpjsHandlers.BPJSWebhookSisaAntrean)
			protected.POST("/setBatalAntrian", bpjsHandlers.BPJSWebhookBatalAntrean)
			protected.POST("/checkInAntrian", bpjsHandlers.BPJSWebhookCheckIn)
			protected.POST("/createPasien", bpjsHandlers.BPJSWebhookPasienBaru)
			protected.POST("/ambilAntreanFarmasi", bpjsHandlers.BPJSWebhookAmbilAntreanFarmasi)
			protected.POST("/getStatusAntreanFarmasi", bpjsHandlers.BPJSWebhookStatusAntreanFarmasi)
		}
	}
}

func registerBPJSWebhookGroup(router *gin.Engine, basePath string) {
	// BPJS Webhook endpoints - these are called BY BPJS to our system
	// Authentication is via x-username and x-password headers
	webhook := router.Group(basePath)
	{
		// Token generation (BPJS calls this first to get token)
		webhook.GET("/token", bpjsHandlers.BPJSWebhookGetToken)

		// Antrean endpoints (authenticated with token)
		antrean := webhook.Group("/antrean")
		antrean.Use(bpjsHandlers.ValidateBPJSWebhookToken())
		{
			antrean.POST("/status", bpjsHandlers.BPJSWebhookStatusAntrean)
			antrean.POST("/ambil", bpjsHandlers.BPJSWebhookAmbilAntrean)
			antrean.POST("/sisa", bpjsHandlers.BPJSWebhookSisaAntrean)
			antrean.POST("/batal", bpjsHandlers.BPJSWebhookBatalAntrean)
			antrean.POST("/checkin", bpjsHandlers.BPJSWebhookCheckIn)
			antrean.POST("/pasien-baru", bpjsHandlers.BPJSWebhookPasienBaru)
		}

		// Jadwal Operasi endpoints
		operasi := webhook.Group("/operasi")
		operasi.Use(bpjsHandlers.ValidateBPJSWebhookToken())
		{
			operasi.POST("/rs", bpjsHandlers.BPJSWebhookJadwalOperasiRS)
			operasi.POST("/pasien", bpjsHandlers.BPJSWebhookJadwalOperasiPasien)
		}

		// Farmasi endpoints
		farmasi := webhook.Group("/farmasi")
		farmasi.Use(bpjsHandlers.ValidateBPJSWebhookToken())
		{
			farmasi.POST("/antrean", bpjsHandlers.BPJSWebhookAmbilAntreanFarmasi)
			farmasi.POST("/status", bpjsHandlers.BPJSWebhookStatusAntreanFarmasi)
		}
	}
}
