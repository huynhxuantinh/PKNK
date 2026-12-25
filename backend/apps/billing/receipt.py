from rest_framework import serializers


class ReceiptSerializer(serializers.Serializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    branch_phone = serializers.CharField(source="branch.phone", read_only=True)
    branch_address = serializers.SerializerMethodField()
    dentist_name = serializers.CharField(source="appointment.dentist.user.full_name", read_only=True)
    exam_at = serializers.DateTimeField(source="appointment.started_at", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)
    patient_name = serializers.CharField(source="patient_profile.user.full_name", read_only=True)
    patient_phone = serializers.CharField(source="patient_profile.user.phone", read_only=True)

    def get_branch_address(self, obj):
        branch = obj.branch
        return ", ".join(filter(None, [branch.address_line, branch.ward.full_name, branch.province.full_name]))
