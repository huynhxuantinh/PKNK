from rest_framework import serializers

from .receipt import ReceiptSerializer

from apps.catalog.models import Service

from .models import Invoice, InvoiceLine, Payment, PayosTransaction


class InvoiceLineSerializer(serializers.ModelSerializer):
    service_id = serializers.IntegerField(read_only=True, allow_null=True)

    class Meta:
        model = InvoiceLine
        fields = ("id_invoice_line", "service_id", "service_code_snapshot", "description", "quantity", "unit_price", "line_total")


class PaymentSerializer(serializers.ModelSerializer):
    source = serializers.SerializerMethodField()

    def get_source(self, obj):
        return "PAYOS" if obj.idempotency_key.startswith("payos:") else "MANUAL"

    class Meta:
        model = Payment
        fields = (
            "id_payment", "payment_number", "method", "amount", "cash_received", "status",
            "external_reference", "source", "posted_at", "voided_at", "void_reason",
        )


class InvoiceSerializer(serializers.ModelSerializer):
    receipt = ReceiptSerializer(source="*", read_only=True)
    appointment_code = serializers.CharField(source="appointment.public_code", read_only=True)
    patient_name = serializers.CharField(source="patient_profile.user.full_name", read_only=True)
    lines = InvoiceLineSerializer(many=True, read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)

    class Meta:
        model = Invoice
        fields = (
            "id_invoice", "receipt", "invoice_number", "appointment_code", "branch_id",
            "patient_profile_id", "patient_name", "replacement_for_id", "status",
            "currency", "subtotal", "discount", "total", "lines", "payments",
            "issued_at", "paid_at", "voided_at", "void_reason", "created_at",
        )


class InvoiceCreateSerializer(serializers.Serializer):
    appointment_code = serializers.CharField(max_length=30)
    replacement_for_id = serializers.IntegerField(required=False, allow_null=True)


class InvoiceReadyAppointmentSerializer(serializers.Serializer):
    """Completed clinical work that can become one draft invoice."""

    appointment_code = serializers.CharField(source="public_code", read_only=True)
    patient_name = serializers.CharField(source="patient_profile.user.full_name", read_only=True)
    dentist_name = serializers.CharField(source="dentist.user.full_name", read_only=True)
    completed_at = serializers.DateTimeField(read_only=True)
    performed_services = serializers.SerializerMethodField()
    estimated_total = serializers.SerializerMethodField()
    billing_basis = serializers.SerializerMethodField()

    def get_performed_services(self, appointment):
        encounter = appointment.clinical_encounter
        if encounter.legacy_billing_allowed and not encounter.performed_services.exists():
            return [{
                "service_name": appointment.service_name_snapshot,
                "quantity": 1,
                "unit_price": appointment.service_price_snapshot,
                "tooth_reference": "",
            }]
        return [
            {
                "service_name": item.service_name_snapshot,
                "quantity": item.quantity,
                "unit_price": item.unit_price_snapshot,
                "tooth_reference": item.tooth_reference,
            }
            for item in encounter.performed_services.all()
        ]

    def get_estimated_total(self, appointment):
        encounter = appointment.clinical_encounter
        if encounter.legacy_billing_allowed and not encounter.performed_services.exists():
            return appointment.service_price_snapshot
        return sum(
            item.unit_price_snapshot * item.quantity
            for item in appointment.clinical_encounter.performed_services.all()
        )

    def get_billing_basis(self, appointment):
        encounter = appointment.clinical_encounter
        return "LEGACY_BOOKING_SNAPSHOT" if encounter.legacy_billing_allowed and not encounter.performed_services.exists() else "PERFORMED_SERVICES"


class InvoiceReadyAppointmentQuerySerializer(serializers.Serializer):
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    limit = serializers.IntegerField(min_value=1, max_value=100, default=20)
    offset = serializers.IntegerField(min_value=0, default=0)

    def validate(self, attrs):
        if attrs.get("date_from") and attrs.get("date_to") and attrs["date_from"] > attrs["date_to"]:
            raise serializers.ValidationError({"date_to": "Ngày đến phải sau hoặc bằng ngày từ."})
        return attrs


class InvoiceListQuerySerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Invoice.Status.choices, required=False)
    appointment_code = serializers.CharField(max_length=30, required=False)
    limit = serializers.IntegerField(min_value=1, max_value=100, default=20)
    offset = serializers.IntegerField(min_value=0, default=0)


class InvoiceLineWriteSerializer(serializers.Serializer):
    service = serializers.PrimaryKeyRelatedField(queryset=Service.objects.all(), required=False, allow_null=True)
    description = serializers.CharField(max_length=255)
    quantity = serializers.IntegerField(min_value=1)
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)


class InvoiceDraftUpdateSerializer(serializers.Serializer):
    discount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, required=False)
    lines = InvoiceLineWriteSerializer(many=True, required=False, allow_empty=True)
    adjustment_reason = serializers.CharField(min_length=3, max_length=1000, trim_whitespace=True)


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=3, max_length=1000, trim_whitespace=True)


class PaymentVoidSerializer(ReasonSerializer):
    cash_refund_confirmed = serializers.BooleanField(required=False, default=False)


class PaymentCreateSerializer(serializers.Serializer):
    cash_received = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=1, required=False)
    def validate(self, attrs):
        received = attrs.get("cash_received")
        if received is not None and (received < attrs["amount"] or received % 1):
            raise serializers.ValidationError({"cash_received": "Tiền khách đưa phải đủ và là số đồng nguyên."})
        return attrs

    # The counter confirms cash only. BANK_TRANSFER is reserved for the
    # verified payOS service path and is never a manually posted payment.
    method = serializers.ChoiceField(choices=[Payment.Method.CASH])
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=1)
    external_reference = serializers.CharField(max_length=100, required=False, allow_blank=True)
    idempotency_key = serializers.CharField(min_length=8, max_length=64)


class PayosReviewTransactionSerializer(serializers.ModelSerializer):
    invoice_id = serializers.IntegerField(source="invoice.pk", read_only=True)
    invoice_number = serializers.CharField(source="invoice.invoice_number", read_only=True)
    patient_name = serializers.CharField(source="invoice.patient_profile.user.full_name", read_only=True)

    class Meta:
        model = PayosTransaction
        fields = (
            "order_code", "invoice_id", "invoice_number", "patient_name", "amount",
            "status", "payos_reference", "checkout_url", "created_at", "updated_at",
        )


class PayosReviewResolutionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("CONFIRM_RECEIVED", "MARK_NOT_RECEIVED"))
    received_amount = serializers.IntegerField(min_value=1, required=False)
    payos_reference = serializers.CharField(max_length=100, required=False, allow_blank=False)
    reason = serializers.CharField(min_length=3, max_length=1000, trim_whitespace=True)

    def validate(self, attrs):
        if attrs["action"] == "CONFIRM_RECEIVED":
            if "received_amount" not in attrs or "payos_reference" not in attrs:
                raise serializers.ValidationError(
                    "Cần nhập số tiền thực nhận và mã tham chiếu payOS."
                )
        return attrs
